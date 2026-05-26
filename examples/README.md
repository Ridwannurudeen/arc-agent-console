# Examples

Minimal copy-paste snippets, one per primitive. They are excluded from the app
build (`tsconfig.json` excludes this folder) — treat them as documentation you can
run with `tsx examples/<file>.ts` after installing the same dependencies as the
main app.

| File | Pattern |
|---|---|
| [`x402-paid-fetch.ts`](x402-paid-fetch.ts) | Wrap `fetch` with x402 v2 on Arc — sign EIP-3009, auto-retry on 402 |
| [`x402-facilitator.ts`](x402-facilitator.ts) | Verify + settle a payment on Arc inside a Next.js route handler |
| [`session-key-grant.ts`](session-key-grant.ts) | Owner grants a Kernel session key scoped to one method on one contract |
| [`session-key-call.ts`](session-key-call.ts) | Agent rebuilds the session account and sends a userOp via Pimlico |

These mirror what the main app does in [`src/lib/`](../src/lib) and
[`src/app/api/agent/decision/route.ts`](../src/app/api/agent/decision/route.ts),
trimmed to the bare API surface so you can fork the relevant piece without
reading the whole app.
