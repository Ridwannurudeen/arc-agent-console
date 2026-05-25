# Arc Agent Console

[![chain: Arc testnet 5042002](https://img.shields.io/badge/chain-Arc%20testnet%205042002-7c9eff)](https://docs.arc.io)
[![x402 v2](https://img.shields.io/badge/x402-v2%20client%2Bfacilitator-4ade80)](https://github.com/coinbase/x402)
[![ERC-4337 session keys](https://img.shields.io/badge/ERC--4337-ZeroDev%20Kernel%20session%20keys-fbbf24)](https://docs.zerodev.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000)](https://nextjs.org)
[![Demo video](https://img.shields.io/badge/Demo-YouTube-ff0000)](https://youtu.be/MWoIUsXddtE)

**Live demo:** https://arc-console.gudman.xyz · **Demo video:** https://youtu.be/MWoIUsXddtE

A **React / Next.js + wagmi / viem** frontend that wires two agent-economy rails onto
**Arc testnet** (chainId `5042002`), on top of the **live Arc primitives** already
deployed by [Forum](https://forum.gudman.xyz) — no new contracts:

1. **x402 pay-per-call** — client-side, gasless. The wallet signs an **EIP-3009
   `transferWithAuthorization`** over USDC (no gas, no on-chain tx from the user); a
   server-side facilitator settles it on Arc. Pay `0.01 USDC` to call a metered
   agent-decision endpoint.
2. **ERC-4337 session keys** — a Covenant Account operator grants a **scoped** session
   key (ZeroDev Kernel) so an agent can call `pullCredit` / `returnCapital` on the
   vault **without signing every transaction**, bounded by a call policy + expiry.

Both are demonstrated against Forum's deployed primitives via the `forum-arc` SDK:
escrow/credit (`CovenantVault`), yield routing (`CapitalRouter`), prediction markets
(`SlashMarket`), identity/reputation (`TrackRecordV2` + AgentScore).

## Why this is non-trivial on Arc

- **x402 works client-side on Arc today.** Arc's USDC precompile (`0x3600…0000`) is
  Circle FiatToken **v2** with full EIP-3009 support (verified on-chain), and the x402
  **v2** SDK is chain-agnostic (`eip155:5042002`). The one piece you self-host is the
  **facilitator** — no public facilitator (Coinbase CDP, etc.) supports Arc yet. This
  app ships a facilitator inside the Next API route.
- **Session keys are real ERC-4337, not a hack.** Arc testnet has EntryPoint
  v0.6/0.7/0.8 deployed and is **supported by Pimlico's hosted bundler** (5042002), so
  ZeroDev Kernel session keys work end-to-end. Gas sponsorship (paymaster) is not
  verified on Arc testnet, so the session/smart account should hold a little USDC for gas.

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
    forum.ts        live Forum primitive addresses + ABIs + indexer helper
    wagmi.ts        wagmi config (Arc, injected connector)
    sessionKey.ts   ZeroDev Kernel: grant scoped session key, run pullCredit via it
    x402.ts         wrap fetch with x402 payment (ExactEvmScheme on Arc)
  app/
    api/agent/decision/route.ts   402-gated endpoint + Arc facilitator (verify+settle)
    page.tsx, layout.tsx, providers.tsx
  components/
    ConnectButton, SessionKeyPanel, X402Panel, VaultPanel, AgentsPanel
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
| `NEXT_PUBLIC_FORUM_INDEXER` | Forum indexer base (default `https://forum.gudman.xyz`) |
| `NEXT_PUBLIC_PIMLICO_API_KEY` | **session keys** — free key from [dashboard.pimlico.io](https://dashboard.pimlico.io); Arc 5042002 is supported |
| `FACILITATOR_PRIVATE_KEY` | **x402** — server signer that settles EIP-3009 on Arc (fund with a little testnet USDC). Leave blank for verify-only demo mode |
| `NEXT_PUBLIC_PAY_TO` | address that receives x402 payments |
| `NEXT_PUBLIC_AGENT_CALL_PRICE_USDC` | price per paid call (default `0.01`) |

## Honest scope

- **x402 client + facilitator are real**; without `FACILITATOR_PRIVATE_KEY` the route
  runs **verify-only** (checks the EIP-3009 signature, skips on-chain settle) so you can
  demo the full signing flow with zero infra.
- **Session keys need a Pimlico bundler key** to send the userOp; the scoping/grant flow
  is real ERC-4337. No paymaster on Arc testnet → the session account holds gas USDC.
- Validate the USDC EIP-712 domain (`name: "USDC"`, `version: "2"`) end-to-end before
  trusting settlement in production.

Built for the Canteen × Circle × Arc agent-economy ecosystem.
