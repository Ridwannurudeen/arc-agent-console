# Architecture — Why Each Arc-Specific Choice Was Made

This document explains the two non-trivial pieces this starter kit pins down for
**Arc testnet (`5042002`)**: a working x402 facilitator and a working ERC-4337
session-key flow. Read it before you swap things out — most "this doesn't work on
Arc" reports trace back to one of the gotchas below.

---

## 1. The Arc chain definition

[`src/lib/chain.ts`](src/lib/chain.ts)

```ts
export const ARC_CHAIN_ID = 5042002;
export const ARC_RPC_URL = process.env.NEXT_PUBLIC_ARC_RPC_URL ?? "https://rpc.testnet.arc.network";
export const arcTestnet = defineChain({
  id: ARC_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  ...
});
export const ARC_CAIP2 = `eip155:${ARC_CHAIN_ID}` as const;
```

Arc's "one token, two interfaces" trick is the load-bearing detail:

- **As gas:** `nativeCurrency` is USDC, exposed to the EVM as **18-decimal native value**.
  Anything that pays for gas (session-key userOps, facilitator broadcasts) uses this view.
- **As ERC-20:** the **6-decimal** precompile at `0x3600…0000` is Circle's
  FiatToken **v2** with full EIP-3009 (`transferWithAuthorization`). Anything that
  signs a USDC transfer (x402 payments) uses this view.

If you fork this and edit decimal handling, keep that split straight or you'll
overpay/underpay by 1e12.

`ARC_CAIP2` is the CAIP-2 string the x402 v2 SDK uses to route schemes to chains.
It is just `eip155:5042002`.

---

## 2. x402 pay-per-call

[`src/lib/x402.ts`](src/lib/x402.ts) (client)
· [`src/app/api/agent/decision/route.ts`](src/app/api/agent/decision/route.ts) (server + facilitator)

### Why a self-hosted facilitator

The x402 v2 SDK is chain-agnostic — the protocol just needs a facilitator that
knows the chain. Public facilitators (e.g. Coinbase CDP) **do not currently
support Arc**, so this kit ships one inside a Next.js API route.

The facilitator is `ExactEvmScheme` from `@x402/evm/exact/facilitator`. It's wired
into the central `x402Facilitator` registry keyed on the Arc CAIP-2 id:

```ts
new x402Facilitator().register(ARC_CAIP2, new ExactEvmFacilitator(signer));
```

The signer is built from a viem `walletClient` extended with `publicActions`
(verify path needs `verifyTypedData`, settle path needs `writeContract`). The
viem-to-x402 type bridge needs an `as unknown as` cast because x402's signer
interface is `Record<string, unknown>` and viem's typed-data generics are strict.

### Why verify-only is the default

Settling on Arc costs a real USDC transaction. The route runs in two modes:

| `FACILITATOR_PRIVATE_KEY` set? | Mode | What happens |
|---|---|---|
| No | `verify-only` | `verifyTypedData` against the EIP-3009 domain — no broadcast |
| Yes | `settled` | Real `transferWithAuthorization` on Arc + `PAYMENT-RESPONSE` header |

Both paths run the same client signing flow, so demoing the protocol needs no
infrastructure. Move to `settled` only when you're sure the EIP-712 domain
(`{ name: "USDC", version: "2", chainId: 5042002, verifyingContract: 0x3600…0000 }`)
matches your client's signed message.

### Header names

x402 v2 uses these — `@x402/core/http` exports helpers and these constants:

```
PAYMENT-REQUIRED   (response, 402)
PAYMENT-SIGNATURE  (request, retry)
PAYMENT-RESPONSE   (response, settled)
```

### `amount` is base units

PaymentRequirements `amount` is a string of **base units** (6-decimal USDC means
`0.01` USDC is `"10000"`), not a float. See `priceInBaseUnits()`.

---

## 3. ERC-4337 session keys

[`src/lib/sessionKey.ts`](src/lib/sessionKey.ts)

### Why Pimlico

Arc testnet has EntryPoint **v0.6, v0.7, v0.8** deployed (verified via Pectra +
reth 1.11.3). Pimlico is the bundler **officially listed as supporting Arc 5042002**
on their hosted endpoint:

```
https://api.pimlico.io/v2/5042002/rpc?apikey=<KEY>
```

Pimlico's free tier (~1.3k userOps/month on testnets) is enough to run this kit
for development. The Pimlico key ends up in the client bundle by design — the
wallet talks to the bundler directly. Use a rate-limited key, not a privileged
one, and rotate it after demos.

### Why no paymaster

Arc testnet does not yet have a verified paymaster, so **the session account pays
its own gas**. Since gas is USDC, the session/smart account must hold a little
USDC at the kernel address before the first userOp. Plan for this in your UX —
the obvious failure mode is "userOp queued, never lands" because the kernel
address is empty.

### Kernel v3.1 + EntryPoint 0.7 + permission validator

The grant flow ([`grantSessionKey`](src/lib/sessionKey.ts)):

1. Build an ECDSA validator from the connected wallet (sudo).
2. Generate a fresh private key for the session.
3. Wrap it in `toECDSASigner` (note: this is **`@zerodev/permissions/signers`**;
   that barrel transitively imports `@zerodev/webauthn-key`, so you must have
   that package installed or `next build` will fail).
4. Define `toCallPolicy` with the exact `{ target, abi, functionName }` tuples
   the session is allowed to call. The default scopes to `pullCredit` /
   `returnCapital` on the demo Covenant Vault — replace with yours.
5. Combine into a `createKernelAccount` with `sudo` + `regular` validators.
6. `serializePermissionAccount` returns a single string that embeds the session
   private key — pass this to the agent. The agent later
   `deserializePermissionAccount` + `createKernelAccountClient` + `sendUserOperation`.

The session key has a **1-hour expiry** by default (see `expiry` in
`grantSessionKey`). Rotate on the same cadence as your operator session.

---

## 4. RPC reliability

Wallet-side RPCs are not interchangeable. Symptoms we've hit on Arc testnet:

- **Stale Rabby custom networks** can reject `eth_sendTransaction` with
  "invalid chain ID" even when the bridge is fine. Forum's `ensureArcNetwork`
  helper shows the safe add-with-fallback-list pattern; tell users to delete
  the saved custom network and reconnect.
- **Public Arc RPC for the app, multiple wallet RPCs for the user.** The app
  reads with `https://rpc.testnet.arc.network` (Arc's canonical). For wallets,
  ship a fallback list (QuickNode, Blockdaemon, default) — wallets that fail to
  resolve their saved RPC will fall through.
- **Don't rely on `window.ethereum` for transaction receipts** — its underlying
  RPC may be broken (e.g. a dead third-party endpoint). Read receipts from your
  app's `publicClient` first, wallet fallback.

---

## 5. What this kit does NOT pin down

These are deliberately not solved for you:

- **Indexer.** The default panels read `https://forum.gudman.xyz/api/…` so you
  have something live to look at. Swap to your own — or remove the panels.
- **Bot scoring / decisions.** `/api/agent/decision` synthesizes a decision from
  Forum AgentScores as a stand-in. Replace with your real model / strategy.
- **Mainnet config.** Everything is testnet (`5042002`). Production needs
  Arc mainnet config + a real paymaster strategy + a non-demo facilitator key.

If you have to add one of these, edit the file, change `chain.ts` /
`forum.ts`, then run `node node_modules/typescript/bin/tsc --noEmit && npm run build`
to be sure the swap didn't break the typed-data domain or the permission policy.
