// x402 v2 paid fetch on Arc testnet (5042002).
//
// Wraps the native fetch so a GET that returns 402 is auto-retried with an
// EIP-3009 USDC `transferWithAuthorization` signature from the connected wallet.
// No gas. No user-broadcast tx.
//
// Run: `tsx examples/x402-paid-fetch.ts`
// Requires: a wallet client connected to Arc with a private key that holds USDC.

import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { defineChain } from "viem";
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";

const ARC_CHAIN_ID = 5042002;
const ARC_CAIP2 = `eip155:${ARC_CHAIN_ID}` as const;
const arcTestnet = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.network"] } },
  testnet: true,
});

async function main() {
  const pk = process.env.PAYER_PRIVATE_KEY as `0x${string}` | undefined;
  const target =
    process.env.PAID_URL ?? "http://localhost:3000/api/agent/decision";
  if (!pk)
    throw new Error("Set PAYER_PRIVATE_KEY (must hold Arc testnet USDC)");

  const account = privateKeyToAccount(pk);
  const walletClient = createWalletClient({
    account,
    chain: arcTestnet,
    transport: http(),
  });

  const paidFetch = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [
      {
        network: ARC_CAIP2,
        client: new ExactEvmScheme({
          address: account.address,
          signTypedData: (msg) =>
            walletClient.signTypedData({ account, ...msg }),
        }),
      },
    ],
  });

  const res = await paidFetch(target);
  console.log("status:", res.status);
  console.log("payment-response:", res.headers.get("PAYMENT-RESPONSE"));
  console.log("body:", await res.json());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
