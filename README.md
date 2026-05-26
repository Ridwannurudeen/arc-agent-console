# Arc Agent Console — Starter Kit

A **React / Next.js + wagmi / viem** starter kit for builders shipping autonomous-agent
apps on **Arc** (chainId `5042002`). Two production-shaped rails wired end-to-end:

1. **x402 pay-per-call** — client-side, gasless. Wallet signs an EIP-3009 USDC
   `transferWithAuthorization`; a server-side facilitator settles on Arc.
2. **ERC-4337 session keys** — Kernel-based scoped delegation so an agent can call a
   bounded set of contract methods without re-signing every transaction.

[![chain: Arc testnet 5042002](https://img.shields.io/badge/chain-Arc%20testnet%205042002-7c9eff)](https://docs.arc.io)
[![x402 v2](https://img.shields.io/badge/x402-v2%20client%2Bfacilitator-4ade80)](https://github.com/coinbase/x402)
[![ERC-4337 session keys](https://img.shields.io/badge/ERC--4337-ZeroDev%20Kernel%20session%20keys-fbbf24)](https://docs.zerodev.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000)](https://nextjs.org)

**Live demo:** https://arc-console.gudman.xyz · **Demo video:** https://youtu.be/MWoIUsXddtE

> Fork this repo, point it at your own contracts, ship a paid + session-key-driven
> agent app on Arc in an afternoon.

## What you can build with this

| Pattern | Where it lives | Fork point |
|---|---|---|
| Metered AI endpoint billed in USDC (no gas for the caller) | [`src/app/api/agent/decision/route.ts`](src/app/api/agent/decision/route.ts) | Swap the decision logic, keep the 402 + facilitator scaffolding |
| Client-side paid `fetch` | [`src/lib/x402.ts`](src/lib/x402.ts) | Already chain-agnostic via CAIP-2 — just import |
| Scoped agent execution via session key | [`src/lib/sessionKey.ts`](src/lib/sessionKey.ts) | Edit the `toCallPolicy` `permissions` array to target your contracts |
| Live indexer reads (vault state, scores, receipts) | [`src/components/VaultPanel.tsx`](src/components/VaultPanel.tsx), [`src/components/AgentsPanel.tsx`](src/components/AgentsPanel.tsx) | Replace `FORUM_INDEXER` with yours, or read raw chain state |

For a guided walkthrough, see [`GETTING_STARTED.md`](GETTING_STARTED.md). For the
Arc-specific reasoning behind the design, see [`ARCHITECTURE.md`](ARCHITECTURE.md).
Minimal copy-paste examples (one per primitive) live in [`examples/`](examples/).

## Why this is non-trivial on Arc

- **x402 works client-side on Arc today.** Arc's USDC precompile (`0x3600…0000`) is
  Circle FiatToken **v2** with full EIP-3009 support (verified on-chain), and the x402
  **v2** SDK is chain-agnostic (`eip155:5042002`). The one piece you self-host is the
  **facilitator** — no public facilitator (Coinbase CDP, etc.) supports Arc yet. This
  kit ships one inside a Next.js API route.
- **Session keys are real ERC-4337, not a hack.** Arc testnet has EntryPoint
  v0.6/0.7/0.8 deployed and is **supported by Pimlico's hosted bundler** (5042002), so
  ZeroDev Kernel session keys work end-to-end. Gas sponsorship (paymaster) is not
  verified on Arc testnet — the session/smart account should hold a little USDC for gas.

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript
- wagmi v2 · viem v2 (`defineChain` for Arc)
- `@x402/fetch` + `@x402/evm` (protocol **v2**)
- `@zerodev/sdk` + `@zerodev/permissions` + `@zerodev/ecdsa-validator` (Kernel, EntryPoint 0.7)

## Architecture

```
src/
  lib/
    chain.ts        Arc testnet chain (viem) + CAIP-2 id
    forum.ts        example target addresses + ABIs + indexer helper
    wagmi.ts        wagmi config (Arc, injected connector)
    sessionKey.ts   ZeroDev Kernel: grant scoped session key, run via it
    x402.ts         wrap fetch with x402 payment (ExactEvmScheme on Arc)
  app/
    api/agent/decision/route.ts   402-gated endpoint + Arc facilitator (verify+settle)
    page.tsx, layout.tsx, providers.tsx
  components/
    ConnectButton, SessionKeyPanel, X402Panel, VaultPanel, AgentsPanel
examples/                        minimal copy-paste snippets per primitive
GETTING_STARTED.md               5-minute fork-to-running path
ARCHITECTURE.md                  why each Arc-specific choice was made
```

## Setup

```bash
npm install
cp env.example .env.local   # then fill in the keys below
npm run dev
```

Environment (`.env.local`):

| var | purpose |
|---|---|
| `NEXT_PUBLIC_ARC_RPC_URL` | Arc RPC (default public; or `arc-canteen rpc-url`) |
| `NEXT_PUBLIC_FORUM_INDEXER` | Optional read-only indexer base (default `https://forum.gudman.xyz`) — swap to your own indexer or remove the panels |
| `NEXT_PUBLIC_PIMLICO_API_KEY` | **session keys** — free key from [dashboard.pimlico.io](https://dashboard.pimlico.io); Arc 5042002 is supported |
| `FACILITATOR_PRIVATE_KEY` | **x402** — server signer that settles EIP-3009 on Arc (fund with a little testnet USDC). Leave blank for verify-only demo mode |
| `NEXT_PUBLIC_PAY_TO` | address that receives x402 payments |
| `NEXT_PUBLIC_AGENT_CALL_PRICE_USDC` | price per paid call (default `0.01`) |

## What's wired up out of the box

The default build calls into a set of **live Arc-testnet contracts** so you can run the
demo immediately without deploying anything ([Forum](https://forum.gudman.xyz)'s
Covenant Accounts — bonded USDC credit lines for autonomous market agents). They serve
as a "real call target" — the session key signs `pullCredit` / `returnCapital` against
a real vault, the indexer panels read real on-chain state. **Replace them with your own
addresses** by editing [`src/lib/forum.ts`](src/lib/forum.ts) and the call-policy
ABI/methods in [`src/lib/sessionKey.ts`](src/lib/sessionKey.ts).

Default targets (Arc testnet):

| | Address | Source |
|---|---|---|
| USDC precompile | `0x3600…0000` | Arc |
| Demo Covenant Vault | `0xf6Cc85fa…3766` | Forum |
| Covenant Vault Factory V2 | `0x4766e3c5…6fe0` | Forum |
| CapitalRouter | `0x13617989…b0afc` | Forum |
| TrackRecordV2 | `0x8f1c8fbf…40a66` | Forum |

## Honest scope

- **x402 client + facilitator are real**; without `FACILITATOR_PRIVATE_KEY` the route
  runs **verify-only** (checks the EIP-3009 signature, skips on-chain settle) so you can
  demo the full signing flow with zero infra.
- **Session keys need a Pimlico bundler key** to send the userOp; the scoping/grant flow
  is real ERC-4337. No paymaster on Arc testnet → the session account holds gas USDC.
- Validate the USDC EIP-712 domain (`name: "USDC"`, `version: "2"`) end-to-end before
  trusting settlement in production.

## License

MIT. Built for the [Agora Agents Hackathon](https://agora.thecanteenapp.com/) ecosystem
(Canteen × Circle × Arc).
