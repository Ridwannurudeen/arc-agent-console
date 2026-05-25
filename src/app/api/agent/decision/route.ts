import { NextRequest, NextResponse } from "next/server";
import {
  createPublicClient,
  createWalletClient,
  http,
  publicActions,
  type Address,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from "@x402/core/http";
import { x402Facilitator } from "@x402/core/facilitator";
import type { PaymentRequired, PaymentRequirements } from "@x402/core/types";
import { ExactEvmScheme as ExactEvmFacilitator } from "@x402/evm/exact/facilitator";
import { toFacilitatorEvmSigner, type FacilitatorEvmSigner } from "@x402/evm";
import { arcTestnet, ARC_CAIP2, ARC_RPC_URL, ARC_CHAIN_ID } from "@/lib/chain";
import { FORUM, USDC_DECIMALS, indexer, type AgentScore } from "@/lib/forum";

export const runtime = "nodejs";

// x402 v2 carries the signed payment on this request header and the 402
// requirements + the settle receipt on these response headers (verified
// against @x402/core compiled header constants).
const PAYMENT_SIGNATURE_HEADER = "PAYMENT-SIGNATURE";
const PAYMENT_REQUIRED_HEADER = "PAYMENT-REQUIRED";
const PAYMENT_RESPONSE_HEADER = "PAYMENT-RESPONSE";

function priceInBaseUnits(): string {
  const usdc = Number(process.env.NEXT_PUBLIC_AGENT_CALL_PRICE_USDC ?? "0.01");
  return BigInt(Math.round(usdc * 10 ** USDC_DECIMALS)).toString();
}

function buildRequirements(payTo: Address): PaymentRequirements {
  return {
    scheme: "exact",
    network: ARC_CAIP2,
    asset: FORUM.usdc,
    amount: priceInBaseUnits(),
    payTo,
    maxTimeoutSeconds: 120,
    extra: { name: "USDC", version: "2" },
  };
}

function paymentRequiredBody(
  requirements: PaymentRequirements,
  resource: string,
): PaymentRequired {
  return {
    x402Version: 2,
    error: "X-PAYMENT required",
    resource: {
      url: resource,
      description:
        "One synthesized agent trading decision from live Forum AgentScores.",
      mimeType: "application/json",
    },
    accepts: [requirements],
  };
}

/** Build a local EVM facilitator that settles EIP-3009 USDC on Arc. */
function makeFacilitator() {
  const account = privateKeyToAccount(
    process.env.FACILITATOR_PRIVATE_KEY as `0x${string}`,
  );
  const client = createWalletClient({
    account,
    chain: arcTestnet,
    transport: http(ARC_RPC_URL),
  }).extend(publicActions);
  // The decorated viem client has every FacilitatorEvmSigner method at runtime
  // (read/verify/write/send/wait/getCode); cast bridges viem's strict typed-data
  // generics to x402's loose Record<string, unknown> signer interface.
  const signer = toFacilitatorEvmSigner(
    client as unknown as Omit<FacilitatorEvmSigner, "getAddresses"> & {
      address: `0x${string}`;
    },
  );
  return new x402Facilitator().register(
    ARC_CAIP2,
    new ExactEvmFacilitator(signer),
  );
}

/** Verify-only mode: check the EIP-3009 signature on-chain without settling. */
async function verifyOnly(
  payload: ReturnType<typeof decodePaymentSignatureHeader>,
  requirements: PaymentRequirements,
): Promise<{ ok: boolean; payer?: string; reason?: string }> {
  const auth = (payload.payload as { authorization?: Record<string, unknown> })
    .authorization;
  if (!auth) return { ok: false, reason: "missing EIP-3009 authorization" };
  const publicClient = createPublicClient({
    chain: arcTestnet,
    transport: http(ARC_RPC_URL),
  });
  const valid = await publicClient.verifyTypedData({
    address: auth.from as `0x${string}`,
    domain: {
      name: requirements.extra.name as string,
      version: requirements.extra.version as string,
      chainId: ARC_CHAIN_ID,
      verifyingContract: requirements.asset as `0x${string}`,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: {
      from: auth.from as `0x${string}`,
      to: auth.to as `0x${string}`,
      value: BigInt(auth.value as string),
      validAfter: BigInt(auth.validAfter as string),
      validBefore: BigInt(auth.validBefore as string),
      nonce: auth.nonce as `0x${string}`,
    },
    signature: (payload.payload as { signature: `0x${string}` }).signature,
  });
  return {
    ok: valid,
    payer: auth.from as string,
    reason: valid ? undefined : "invalid signature",
  };
}

async function synthesizeDecision() {
  const agents = await indexer<AgentScore[]>("/agents");
  const freshest = agents
    .filter((a) => a.recordCount > 0)
    .sort((a, b) => b.recordCount - a.recordCount)[0];
  if (!freshest) throw new Error("no agents with records");
  const scoreV1 = freshest.scoreV1 ?? 0;
  const decision = scoreV1 >= 60 ? "BUY" : "HOLD";
  return {
    botId: freshest.botId,
    scoreV1,
    recordCount: freshest.recordCount,
    decision,
    note: `${freshest.label ?? freshest.botId} scored ${scoreV1} over ${freshest.recordCount} records -> ${decision}.`,
  };
}

export async function GET(req: NextRequest) {
  const payTo = process.env.NEXT_PUBLIC_PAY_TO as Address | undefined;
  if (!payTo) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_PAY_TO not configured" },
      { status: 500 },
    );
  }
  const resource = req.nextUrl.origin + req.nextUrl.pathname;
  const requirements = buildRequirements(payTo);

  const signatureHeader = req.headers.get(PAYMENT_SIGNATURE_HEADER);
  if (!signatureHeader) {
    const body = paymentRequiredBody(requirements, resource);
    return NextResponse.json(body, {
      status: 402,
      headers: {
        [PAYMENT_REQUIRED_HEADER]: encodePaymentRequiredHeader(body),
      },
    });
  }

  let payload;
  try {
    payload = decodePaymentSignatureHeader(signatureHeader);
  } catch {
    return NextResponse.json(
      { error: "malformed payment header" },
      { status: 400 },
    );
  }

  const settling = Boolean(process.env.FACILITATOR_PRIVATE_KEY);
  let mode: "settled" | "verify-only";
  let settleHeader: string | undefined;

  if (settling) {
    const facilitator = makeFacilitator();
    const verifyRes = await facilitator.verify(payload, requirements);
    if (!verifyRes.isValid) {
      return NextResponse.json(
        {
          error: "payment verification failed",
          reason: verifyRes.invalidReason,
        },
        { status: 402 },
      );
    }
    const settleRes = await facilitator.settle(payload, requirements);
    if (!settleRes.success) {
      return NextResponse.json(
        { error: "settlement failed", reason: settleRes.errorReason },
        { status: 402 },
      );
    }
    settleHeader = encodePaymentResponseHeader(settleRes);
    mode = "settled";
  } else {
    const v = await verifyOnly(payload, requirements);
    if (!v.ok) {
      return NextResponse.json(
        { error: "payment verification failed", reason: v.reason },
        { status: 402 },
      );
    }
    settleHeader = encodePaymentResponseHeader({
      success: true,
      transaction: "",
      network: ARC_CAIP2,
      payer: v.payer,
    });
    mode = "verify-only";
  }

  const decision = await synthesizeDecision();
  return NextResponse.json(
    { ...decision, paid: true, mode },
    { headers: { [PAYMENT_RESPONSE_HEADER]: settleHeader } },
  );
}
