// Agent rebuilds the session account from the serialized blob and sends a userOp.
// Uses Pimlico's hosted bundler at Arc testnet (5042002).
//
// The session account must hold a little USDC on Arc — gas is USDC there and no
// verified paymaster is available on testnet.

import { createPublicClient, encodeFunctionData, http, parseUnits } from "viem";
import { defineChain, parseAbi } from "viem";
import { createKernelAccountClient } from "@zerodev/sdk";
import { getEntryPoint, KERNEL_V3_1 } from "@zerodev/sdk/constants";
import { deserializePermissionAccount } from "@zerodev/permissions";

const ARC_CHAIN_ID = 5042002;
const arc = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.network"] } },
  testnet: true,
});

// Must mirror what the owner scoped in session-key-grant.ts.
const TARGET = "0xf6Cc85fa088B35c4A28c822486E3aAb51Ffc3766" as `0x${string}`;
const TARGET_ABI = parseAbi(["function pullCredit(uint256 amount)"]);
const USDC_DECIMALS = 6;

function bundlerUrl(): string {
  const k =
    process.env.NEXT_PUBLIC_PIMLICO_API_KEY ?? process.env.PIMLICO_API_KEY;
  if (!k) throw new Error("Set PIMLICO_API_KEY (free at dashboard.pimlico.io)");
  return `https://api.pimlico.io/v2/${ARC_CHAIN_ID}/rpc?apikey=${k}`;
}

export async function runPullCredit(
  serialized: string,
  amountUsdc: string,
): Promise<string> {
  const entryPoint = getEntryPoint("0.7");
  const publicClient = createPublicClient({ chain: arc, transport: http() });

  const account = await deserializePermissionAccount(
    publicClient,
    entryPoint,
    KERNEL_V3_1,
    serialized,
  );

  const kernel = createKernelAccountClient({
    account,
    chain: arc,
    bundlerTransport: http(bundlerUrl()),
  });

  const callData = await account.encodeCalls([
    {
      to: TARGET,
      value: BigInt(0),
      data: encodeFunctionData({
        abi: TARGET_ABI,
        functionName: "pullCredit",
        args: [parseUnits(amountUsdc, USDC_DECIMALS)],
      }),
    },
  ]);

  // No owner signature needed — the call policy authorises it.
  return kernel.sendUserOperation({ callData });
}
