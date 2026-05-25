import { parseAbi, type Address } from "viem";

/**
 * Forum's live Arc-testnet primitives (verified addresses from
 * forum/deployments/arc-testnet.json). This console wires onto these directly —
 * no new contracts. USDC is the 6-decimal ERC-20 precompile.
 */
export const FORUM = {
  usdc: "0x3600000000000000000000000000000000000000" as Address,
  // escrow / credit
  covenantVault: "0xd126e11b3e79e9af23b021d793097a5902aae3ef" as Address,
  covenantVaultV2: "0x9e08cc6e3ba3026a61139fecd7ba98086a94abf5" as Address,
  covenantVaultFactoryV2:
    "0x4766e3c506a5ff543d12f672ed5f167fabe26fe0" as Address,
  // yield routing
  capitalRouter: "0x13617989cd443147b6f14ff98e492c6175bb0afc" as Address,
  idleStrategyAdapter: "0xa47f32dfdfc199a2df34d96029273ca0e2c7d343" as Address,
  // identity / reputation
  trackRecordV2: "0x8f1c8fbf569146f32ddfb5b817bf2bd213840a66" as Address,
  riskKernelV2: "0x0af356f280af1d8b7a43f0746c581614feec4055" as Address,
  // prediction market
  slashMarket: "0xcc2d9101fc5851b6fab9b739a177f2a642a5ef76" as Address,
  // a live, agent-operated demo Covenant Account to read for the UI default
  demoVault: "0xf6Cc85fa088B35c4A28c822486E3aAb51Ffc3766" as Address,
} as const;

export const USDC_DECIMALS = 6;

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);

/** Minimal CovenantVault surface this console reads/operates via a session key. */
export const covenantVaultAbi = parseAbi([
  "function assets() view returns (uint256)",
  "function availableCredit() view returns (uint256)",
  "function operatorOutstanding() view returns (uint256)",
  "function state() view returns (uint8)",
  "function deposit(uint256 amount) returns (uint256 shares)",
  "function pullCredit(uint256 amount)",
  "function returnCapital(uint256 amount)",
]);

export const capitalRouterAbi = parseAbi([
  "function assets() view returns (uint256)",
  "function perSharePrice() view returns (uint256)",
  "function targetVaultCount() view returns (uint256)",
  "function rebalance() returns (uint256 vaultsTouched)",
]);

/** Live Forum indexer (AgentScore, vault snapshots, receipts). */
export const FORUM_INDEXER =
  process.env.NEXT_PUBLIC_FORUM_INDEXER ?? "https://forum.gudman.xyz";

export async function indexer<T = unknown>(path: string): Promise<T> {
  const res = await fetch(`${FORUM_INDEXER}/api${path}`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`indexer ${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export type AgentScore = {
  botId: string;
  kind?: string;
  signer?: string;
  recordCount: number;
  scoreV1?: number;
  verifiedPnl?: string;
  label?: string | null;
  linkedVaults?: string[];
};
