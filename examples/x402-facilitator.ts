// x402 v2 verify + settle on Arc, inside a Next.js Route Handler.
//
// Drop this into `app/api/<your-route>/route.ts`. With FACILITATOR_PRIVATE_KEY set
// it broadcasts the EIP-3009 transfer on Arc and returns PAYMENT-RESPONSE; without
// it falls back to a `verifyTypedData` check so you can demo zero-infra.

import { NextRequest, NextResponse } from "next/server";
import {
  createPublicClient,
  createWalletClient,
  http,
  publicActions,
  type Address,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { defineChain } from "viem";
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from "@x402/core/http";
import { x402Facilitator } from "@x402/core/facilitator";
import type { PaymentRequirements } from "@x402/core/types";
import { ExactEvmScheme as ExactEvmFacilitator } from "@x402/evm/exact/facilitator";
import { toFacilitatorEvmSigner, type FacilitatorEvmSigner } from "@x402/evm";

const ARC_CHAIN_ID = 5042002;
const ARC_CAIP2 = `eip155:${ARC_CHAIN_ID}` as const;
const USDC_PRECOMPILE = "0x3600000000000000000000000000000000000000" as Address;

const arc = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.network"] } },
  testnet: true,
});

const requirements: PaymentRequirements = {
  scheme: "exact",
  network: ARC_CAIP2,
  asset: USDC_PRECOMPILE,
  amount: "10000", // 0.01 USDC, 6 decimals
  payTo: process.env.NEXT_PUBLIC_PAY_TO as Address,
  maxTimeoutSeconds: 120,
  extra: { name: "USDC", version: "2" },
};

export async function GET(req: NextRequest) {
  const sig = req.headers.get("PAYMENT-SIGNATURE");
  if (!sig) {
    const body = {
      x402Version: 2,
      error: "X-PAYMENT required",
      resource: { url: req.nextUrl.toString(), mimeType: "application/json" },
      accepts: [requirements],
    };
    return NextResponse.json(body, {
      status: 402,
      headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(body) },
    });
  }

  const payload = decodePaymentSignatureHeader(sig);
  const key = process.env.FACILITATOR_PRIVATE_KEY as `0x${string}` | undefined;

  if (key) {
    const account = privateKeyToAccount(key);
    const client = createWalletClient({
      account,
      chain: arc,
      transport: http(),
    }).extend(publicActions);
    const signer = toFacilitatorEvmSigner(
      client as unknown as Omit<FacilitatorEvmSigner, "getAddresses"> & {
        address: `0x${string}`;
      },
    );
    const fac = new x402Facilitator().register(
      ARC_CAIP2,
      new ExactEvmFacilitator(signer),
    );
    const verify = await fac.verify(payload, requirements);
    if (!verify.isValid)
      return NextResponse.json(
        { error: verify.invalidReason },
        { status: 402 },
      );
    const settle = await fac.settle(payload, requirements);
    if (!settle.success)
      return NextResponse.json({ error: settle.errorReason }, { status: 402 });
    return NextResponse.json(
      { ok: true, mode: "settled" },
      { headers: { "PAYMENT-RESPONSE": encodePaymentResponseHeader(settle) } },
    );
  }

  // verify-only fallback
  const pub = createPublicClient({ chain: arc, transport: http() });
  const auth = (payload.payload as { authorization: Record<string, string> })
    .authorization;
  const valid = await pub.verifyTypedData({
    address: auth.from as `0x${string}`,
    domain: {
      name: "USDC",
      version: "2",
      chainId: ARC_CHAIN_ID,
      verifyingContract: USDC_PRECOMPILE,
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
      value: BigInt(auth.value),
      validAfter: BigInt(auth.validAfter),
      validBefore: BigInt(auth.validBefore),
      nonce: auth.nonce as `0x${string}`,
    },
    signature: (payload.payload as { signature: `0x${string}` }).signature,
  });
  if (!valid)
    return NextResponse.json({ error: "invalid signature" }, { status: 402 });
  return NextResponse.json({ ok: true, mode: "verify-only" });
}
