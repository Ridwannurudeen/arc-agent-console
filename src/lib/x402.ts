import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import type { SignTypedDataParameters, WalletClient } from "viem";
import { ARC_CAIP2 } from "./chain";

/**
 * Wraps the native fetch with x402 v2 pay-per-call for Arc. The returned fetch
 * transparently answers 402 responses by signing an EIP-3009 USDC authorization
 * with the connected wallet (no gas, no user-broadcast tx) and retrying.
 */
export function makePaidFetch(walletClient: WalletClient): typeof fetch {
  const account = walletClient.account;
  if (!account) throw new Error("Wallet client has no account");

  // The ExactEvmScheme client signer only needs `address` + `signTypedData`.
  // wagmi's WalletClient.signTypedData expects an explicit `account`, so adapt it.
  const signer = {
    address: account.address,
    signTypedData: (message: {
      domain: Record<string, unknown>;
      types: Record<string, unknown>;
      primaryType: string;
      message: Record<string, unknown>;
    }) =>
      walletClient.signTypedData({
        account,
        ...message,
      } as unknown as SignTypedDataParameters),
  };

  return wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: ARC_CAIP2, client: new ExactEvmScheme(signer) }],
  });
}
