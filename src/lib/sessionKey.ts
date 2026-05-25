import {
  createPublicClient,
  http,
  encodeFunctionData,
  parseUnits,
  type Account,
  type Chain,
  type Transport,
  type WalletClient,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createKernelAccount, createKernelAccountClient } from "@zerodev/sdk";
import { getEntryPoint, KERNEL_V3_1 } from "@zerodev/sdk/constants";
import { signerToEcdsaValidator } from "@zerodev/ecdsa-validator";
import {
  toPermissionValidator,
  serializePermissionAccount,
  deserializePermissionAccount,
} from "@zerodev/permissions";
import { toECDSASigner } from "@zerodev/permissions/signers";
import { toCallPolicy, CallPolicyVersion } from "@zerodev/permissions/policies";
import { arcTestnet, ARC_CHAIN_ID, ARC_RPC_URL } from "@/lib/chain";
import { FORUM, USDC_DECIMALS, covenantVaultAbi } from "@/lib/forum";

const entryPoint = getEntryPoint("0.7");

// Read-only client for building / deserializing the Kernel account.
const publicClient = createPublicClient({
  chain: arcTestnet,
  transport: http(ARC_RPC_URL),
});

// Pimlico is the only verified bundler for Arc testnet. Arc has no verified
// paymaster, so the Kernel account itself pays gas — it must hold a little USDC
// (the native gas token) for the agent's userOps to land.
function bundlerUrl(): string {
  const apiKey = process.env.NEXT_PUBLIC_PIMLICO_API_KEY;
  if (!apiKey) throw new Error("Set NEXT_PUBLIC_PIMLICO_API_KEY in .env.local");
  return `https://api.pimlico.io/v2/${ARC_CHAIN_ID}/rpc?apikey=${apiKey}`;
}

/**
 * Owner grants a scoped session key. The connected wallet stays the sudo
 * validator; a freshly generated key becomes a `regular` validator bounded by a
 * call policy (only pullCredit/returnCapital on demoVault) and a 1-hour expiry.
 * Returns the serialized session account (private key embedded) for the agent.
 */
export async function grantSessionKey(
  walletClient: WalletClient<Transport, Chain, Account>,
): Promise<{
  sessionAccountAddress: string;
  serialized: string;
  expiry: number;
}> {
  const ecdsaValidator = await signerToEcdsaValidator(publicClient, {
    entryPoint,
    signer: walletClient,
    kernelVersion: KERNEL_V3_1,
  });

  const sessionPrivateKey = generatePrivateKey();
  const sessionKeySigner = await toECDSASigner({
    signer: privateKeyToAccount(sessionPrivateKey),
  });

  const expiry = Math.floor(Date.now() / 1000) + 60 * 60;

  const callPolicy = toCallPolicy({
    policyVersion: CallPolicyVersion.V0_0_4,
    permissions: [
      {
        target: FORUM.demoVault,
        valueLimit: BigInt(0),
        abi: covenantVaultAbi,
        functionName: "pullCredit",
      },
      {
        target: FORUM.demoVault,
        valueLimit: BigInt(0),
        abi: covenantVaultAbi,
        functionName: "returnCapital",
      },
    ],
  });

  const permissionPlugin = await toPermissionValidator(publicClient, {
    entryPoint,
    signer: sessionKeySigner,
    policies: [callPolicy],
    kernelVersion: KERNEL_V3_1,
  });

  const sessionKeyAccount = await createKernelAccount(publicClient, {
    entryPoint,
    plugins: { sudo: ecdsaValidator, regular: permissionPlugin },
    kernelVersion: KERNEL_V3_1,
  });

  const serialized = await serializePermissionAccount(
    sessionKeyAccount,
    sessionPrivateKey,
  );

  return {
    sessionAccountAddress: sessionKeyAccount.address,
    serialized,
    expiry,
  };
}

/**
 * Agent reconstructs the session account from the serialized blob and sends a
 * `pullCredit(amountUsdc)` userOp on demoVault — no owner signature required.
 * Returns the userOp hash.
 */
export async function runPullCreditViaSessionKey(
  serialized: string,
  amountUsdc: string,
): Promise<string> {
  const sessionKeyAccount = await deserializePermissionAccount(
    publicClient,
    entryPoint,
    KERNEL_V3_1,
    serialized,
  );

  const kernelClient = createKernelAccountClient({
    account: sessionKeyAccount,
    chain: arcTestnet,
    bundlerTransport: http(bundlerUrl()),
  });

  const callData = await sessionKeyAccount.encodeCalls([
    {
      to: FORUM.demoVault,
      value: BigInt(0),
      data: encodeFunctionData({
        abi: covenantVaultAbi,
        functionName: "pullCredit",
        args: [parseUnits(amountUsdc, USDC_DECIMALS)],
      }),
    },
  ]);

  return kernelClient.sendUserOperation({ callData });
}
