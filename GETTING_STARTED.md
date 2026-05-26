# Getting Started — Arc Agent Console Starter Kit

A five-minute path from fork to a running agent app on **Arc testnet** (chainId
`5042002`).

## 1. Fork & install

```bash
git clone https://github.com/Ridwannurudeen/arc-agent-console.git
cd arc-agent-console
npm install
```

`legacy-peer-deps` is set in `.npmrc` because ZeroDev / x402 / wagmi pin different
viem ranges. Don't fight it.

## 2. Get the one required key

For session keys to actually broadcast userOps, you need a **Pimlico bundler key**
(free):

1. Sign in at [dashboard.pimlico.io](https://dashboard.pimlico.io).
2. Create an API key. Arc testnet `5042002` is supported on the free tier
   (~1.3k userOps/mo).
3. `cp env.example .env.local` and set `NEXT_PUBLIC_PIMLICO_API_KEY=pim_…`.

You can skip this if you only want to demo the x402 signing flow (verify-only
mode runs without any keys).

## 3. Run it

```bash
npm run dev
# open http://localhost:3000
```

You'll see two panels:

- **x402 paid call** — connect any injected wallet (MetaMask / Rabby), click "Pay
  0.01 USDC" — it signs an EIP-3009 authorization and posts to the local
  `/api/agent/decision` route. With no `FACILITATOR_PRIVATE_KEY` set, the route
  verifies your signature and returns the decision (no on-chain settle).
- **Session keys** — connect a wallet that holds a little Arc testnet USDC (Arc's
  native gas token), click "Grant session key" → "Pull credit" — the session key
  sends a real userOp via Pimlico that calls `pullCredit` on the demo Covenant
  Vault.

## 4. Swap in your own contracts

The starter kit is wired against [Forum](https://forum.gudman.xyz)'s live Covenant
Account contracts so you have a real target to call out of the box. To point it at
yours:

### Change session-key targets

In [`src/lib/sessionKey.ts`](src/lib/sessionKey.ts), edit the `toCallPolicy`
`permissions` array — each entry binds a `target` address + `abi` + `functionName`
that the session key is allowed to call. Add or remove entries to fit your contract
surface.

### Change indexer reads

[`src/lib/forum.ts`](src/lib/forum.ts) holds the example target addresses and a
tiny `indexer<T>(path)` helper that hits `https://forum.gudman.xyz/api/…`. Replace
`FORUM_INDEXER` (env var) with your own indexer, or delete the
`VaultPanel` / `AgentsPanel` components if you don't have one.

### Change the paid endpoint

In [`src/app/api/agent/decision/route.ts`](src/app/api/agent/decision/route.ts) the
402 response declares `amount` + `payTo` + `network` for the x402 client; the
settle path runs `ExactEvmScheme.settle()` on Arc. Keep the structure, swap the
business logic.

## 5. Run a real x402 settle on Arc (optional)

Verify-only is fine for a demo. For real on-chain settlement:

1. Generate a server private key and put it in `.env.local` as
   `FACILITATOR_PRIVATE_KEY`. Fund the address with a small amount of Arc testnet
   USDC for gas.
2. Set `NEXT_PUBLIC_PAY_TO` to the address that should receive the payments.
3. Restart the dev server. The 402 route will now call
   `ExactEvmScheme.settle({ requirements, payment })` from
   [`@x402/evm/exact/facilitator`](https://www.npmjs.com/package/@x402/evm) to
   broadcast `transferWithAuthorization` on Arc.

## 6. Deploy

The repo is a stock Next.js 15 app — `npm run build` then run anywhere that supports
Node ≥ 20. For a reference deploy, see
`https://arc-console.gudman.xyz` (single `next start` behind nginx + certbot
webroot on a VPS — no platform lock-in).

## Common gotchas

- **`npx tsc` is misleading on some machines** — use `node node_modules/typescript/bin/tsc --noEmit` to typecheck against the local TS.
- **Build wrapper exit code can lie** — read the build log for "Compiled successfully" rather than trusting `$?`.
- **Pimlico key ends up in the client bundle** by design (the wallet talks to the bundler directly). Use a key with rate limits, not a privileged one.
- **Rabby caches Arc network metadata.** If a wallet rejects switching with "invalid chain ID", have the user delete their saved Arc custom network and reconnect — the helper at `frontend ensureArcNetwork()` (see [Forum's bridge fix](https://github.com/Ridwannurudeen/forum)) shows the safe re-add pattern.
