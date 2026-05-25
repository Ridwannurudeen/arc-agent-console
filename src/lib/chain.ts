import { defineChain } from "viem";

export const ARC_CHAIN_ID = 5042002;

export const ARC_RPC_URL =
  process.env.NEXT_PUBLIC_ARC_RPC_URL ?? "https://rpc.testnet.arc.network";

/**
 * Arc testnet. USDC is the native gas token (exposed to the EVM as 18-decimal
 * native value) AND a 6-decimal ERC-20 at the precompile `0x3600…0000` — Arc's
 * "one token, two interfaces". `nativeCurrency` here describes the gas token;
 * for ERC-20 / x402 amounts use {@link USDC_DECIMALS}.
 */
export const arcTestnet = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [ARC_RPC_URL] } },
  blockExplorers: {
    default: { name: "Arcscan", url: "https://testnet.arcscan.app" },
  },
  testnet: true,
});

/** CAIP-2 id for x402 (`eip155:<chainId>`). */
export const ARC_CAIP2 = `eip155:${ARC_CHAIN_ID}` as const;
