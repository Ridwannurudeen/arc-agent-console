"use client";

import { useQuery } from "@tanstack/react-query";
import { createPublicClient, formatUnits, http } from "viem";
import { arcTestnet, ARC_RPC_URL } from "@/lib/chain";
import { FORUM, USDC_DECIMALS, covenantVaultAbi, indexer } from "@/lib/forum";

type CovenantSnapshot = {
  state?: string;
  assetsMicros?: string;
  outstandingMicros?: string;
};

type OnchainSnapshot = {
  assets: bigint;
  availableCredit: bigint;
  operatorOutstanding: bigint;
  state: number;
};

const STATE_LABELS: Record<number, string> = { 0: "ACTIVE", 1: "PAUSED" };

function usdc(micros: bigint | string | undefined): string {
  if (micros === undefined) return "—";
  const value = typeof micros === "string" ? BigInt(micros) : micros;
  return `${formatUnits(value, USDC_DECIMALS)} USDC`;
}

const publicClient = createPublicClient({
  chain: arcTestnet,
  transport: http(ARC_RPC_URL),
});

export function VaultPanel() {
  const indexed = useQuery({
    queryKey: ["forum", "covenant", FORUM.demoVault],
    queryFn: () => indexer<CovenantSnapshot>(`/covenant/${FORUM.demoVault}`),
  });

  const onchain = useQuery({
    queryKey: ["onchain", "covenant", FORUM.demoVault],
    queryFn: async (): Promise<OnchainSnapshot> => {
      const [assets, availableCredit, operatorOutstanding, state] =
        await Promise.all([
          publicClient.readContract({
            address: FORUM.demoVault,
            abi: covenantVaultAbi,
            functionName: "assets",
          }),
          publicClient.readContract({
            address: FORUM.demoVault,
            abi: covenantVaultAbi,
            functionName: "availableCredit",
          }),
          publicClient.readContract({
            address: FORUM.demoVault,
            abi: covenantVaultAbi,
            functionName: "operatorOutstanding",
          }),
          publicClient.readContract({
            address: FORUM.demoVault,
            abi: covenantVaultAbi,
            functionName: "state",
          }),
        ]);
      return { assets, availableCredit, operatorOutstanding, state };
    },
  });

  return (
    <section className="panel">
      <div className="eyebrow">Escrow · credit</div>
      <h2>Demo Covenant Account</h2>
      <p className="sub mono">{FORUM.demoVault}</p>

      <div className="kv">
        <span className="k">Indexer · state</span>
        <span>
          {indexed.isLoading ? "loading…" : (indexed.data?.state ?? "—")}
        </span>
      </div>
      <div className="kv">
        <span className="k">Indexer · assets</span>
        <span>
          {indexed.isLoading ? "loading…" : usdc(indexed.data?.assetsMicros)}
        </span>
      </div>
      <div className="kv">
        <span className="k">Indexer · outstanding</span>
        <span>
          {indexed.isLoading
            ? "loading…"
            : usdc(indexed.data?.outstandingMicros)}
        </span>
      </div>

      <div className="kv">
        <span className="k">On-chain · state</span>
        <span>
          {onchain.isLoading
            ? "loading…"
            : onchain.data
              ? (STATE_LABELS[onchain.data.state] ?? `#${onchain.data.state}`)
              : "—"}
        </span>
      </div>
      <div className="kv">
        <span className="k">On-chain · assets</span>
        <span>
          {onchain.isLoading ? "loading…" : usdc(onchain.data?.assets)}
        </span>
      </div>
      <div className="kv">
        <span className="k">On-chain · available credit</span>
        <span>
          {onchain.isLoading ? "loading…" : usdc(onchain.data?.availableCredit)}
        </span>
      </div>
      <div className="kv">
        <span className="k">On-chain · outstanding</span>
        <span>
          {onchain.isLoading
            ? "loading…"
            : usdc(onchain.data?.operatorOutstanding)}
        </span>
      </div>

      {indexed.error && (
        <div className="status err">
          Indexer read failed: {(indexed.error as Error).message}
        </div>
      )}
      {onchain.error && (
        <div className="status err">
          On-chain read failed: {(onchain.error as Error).message}
        </div>
      )}

      <p className="muted" style={{ marginTop: 12 }}>
        This is the same vault an agent operates via a session key — the indexer
        snapshot and the live on-chain reads should cross-check.
      </p>
    </section>
  );
}
