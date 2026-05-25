"use client";

import { useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { makePaidFetch } from "@/lib/x402";

type Decision = {
  botId: string;
  scoreV1: number;
  recordCount: number;
  decision: "BUY" | "HOLD";
  note: string;
  paid: boolean;
  mode: "settled" | "verify-only";
};

export function X402Panel() {
  const { isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();
  const [status, setStatus] = useState("");
  const [statusKind, setStatusKind] = useState<"ok" | "err" | "">("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [loading, setLoading] = useState(false);

  async function pay() {
    if (!walletClient) return;
    setLoading(true);
    setStatus("Awaiting wallet signature (EIP-3009 USDC authorization)...");
    setStatusKind("");
    setDecision(null);
    try {
      const paidFetch = makePaidFetch(walletClient);
      const res = await paidFetch("/api/agent/decision");
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as Decision;
      setDecision(data);
      setStatus(`Paid (${data.mode}). Agent decision delivered.`);
      setStatusKind("ok");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Payment failed");
      setStatusKind("err");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel">
      <p className="eyebrow">x402 pay-per-call</p>
      <h2>Agent decision</h2>
      <p className="sub">
        Pay a 0.01 USDC micropayment per request. The wallet signs an EIP-3009
        USDC authorization off-chain &mdash; no gas, no user-broadcast
        transaction.
      </p>

      <button
        className="btn"
        onClick={pay}
        disabled={!isConnected || !walletClient || loading}
      >
        {loading
          ? "Signing & paying..."
          : "Pay 0.01 USDC -> get agent decision"}
      </button>

      {decision && (
        <div style={{ marginTop: 16 }}>
          <div className="kv">
            <span className="k">Bot</span>
            <span className="mono">{decision.botId}</span>
          </div>
          <div className="kv">
            <span className="k">Score v1</span>
            <span className="mono">{decision.scoreV1}</span>
          </div>
          <div className="kv">
            <span className="k">Records</span>
            <span className="mono">{decision.recordCount}</span>
          </div>
          <div className="kv">
            <span className="k">Decision</span>
            <span className="chip ok">{decision.decision}</span>
          </div>
          <div className="kv">
            <span className="k">Settlement</span>
            <span className="mono">{decision.mode}</span>
          </div>
          <p className="muted" style={{ marginTop: 10 }}>
            {decision.note}
          </p>
        </div>
      )}

      <p className={`status${statusKind ? ` ${statusKind}` : ""}`}>{status}</p>
      {!isConnected && <p className="muted">Connect a wallet to pay.</p>}
    </section>
  );
}
