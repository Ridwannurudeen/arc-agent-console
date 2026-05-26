// Owner grants a Kernel session key scoped to one method on one contract.
//
// Run from a script with a viem WalletClient already connected to Arc testnet.
// The serialized blob it returns is what you hand the agent.

import {
  createPublicClient,
  http,
  type Account,
  type Chain,
  type Transport,
  type WalletClient,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { defineChain, parseAbi } from "viem";
import { createKernelAccount } from "@zerodev/sdk";
import { getEntryPoint, KERNEL_V3_1 } from "@zerodev/sdk/constants";
import { signerToEcdsaValidator } from "@zerodev/ecdsa-validator";
import {
  toPermissionValidator,
  serializePermissionAccount,
} from "@zerodev/permissions";
import { toECDSASigner } from "@zerodev/permissions/signers";
import { toCallPolicy, CallPolicyVersion } from "@zerodev/permissions/policies";

const ARC_CHAIN_ID = 5042002;
const arc = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.network"] } },
  testnet: true,
});

// Replace these two with your own target contract + ABI.
const TARGET = "0xf6Cc85fa088B35c4A28c822486E3aAb51Ffc3766" as `0x${string}`;
const TARGET_ABI = parseAbi(["function pullCredit(uint256 amount)"]);

export async function grantSessionKey(
  ownerWallet: WalletClient<Transport, Chain, Account>,
): Promise<{
  sessionAccountAddress: string;
  serialized: string;
  expiry: number;
}> {
  const entryPoint = getEntryPoint("0.7");
  const publicClient = createPublicClient({ chain: arc, transport: http() });

  // Owner becomes the sudo validator.
  const sudo = await signerToEcdsaValidator(publicClient, {
    entryPoint,
    signer: ownerWallet,
    kernelVersion: KERNEL_V3_1,
  });

  // Fresh keypair becomes the (scoped) regular validator.
  const sessionPrivateKey = generatePrivateKey();
  const sessionSigner = await toECDSASigner({
    signer: privateKeyToAccount(sessionPrivateKey),
  });

  const callPolicy = toCallPolicy({
    policyVersion: CallPolicyVersion.V0_0_4,
    permissions: [
      {
        target: TARGET,
        valueLimit: BigInt(0),
        abi: TARGET_ABI,
        functionName: "pullCredit",
      },
    ],
  });

  const regular = await toPermissionValidator(publicClient, {
    entryPoint,
    signer: sessionSigner,
    policies: [callPolicy],
    kernelVersion: KERNEL_V3_1,
  });

  const account = await createKernelAccount(publicClient, {
    entryPoint,
    plugins: { sudo, regular },
    kernelVersion: KERNEL_V3_1,
  });

  // `serialized` embeds the session private key — store it like a secret.
  const serialized = await serializePermissionAccount(
    account,
    sessionPrivateKey,
  );
  return {
    sessionAccountAddress: account.address,
    serialized,
    expiry: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour
  };
}
