"use client";

import { useQuery } from "@tanstack/react-query";
import { indexer, type AgentScore } from "@/lib/forum";

type AgentsResponse = { agents: AgentScore[] } | AgentScore[];

function shortId(botId: string): string {
  if (botId.length <= 14) return botId;
  return `${botId.slice(0, 8)}…${botId.slice(-4)}`;
}

function isRecomputed(verifiedPnl?: string): boolean {
  return (verifiedPnl ?? "").toLowerCase().includes("recomputed");
}

export function AgentsPanel() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["forum", "agents"],
    queryFn: () => indexer<AgentsResponse>("/agents"),
  });

  const agents: AgentScore[] = Array.isArray(data)
    ? data
    : (data?.agents ?? []);
  const top = [...agents]
    .sort((a, b) => b.recordCount - a.recordCount)
    .slice(0, 6);

  return (
    <section className="panel">
      <div className="eyebrow">Identity · reputation</div>
      <h2>Live agents on Forum</h2>
      <p className="sub">
        Top operators by on-chain track record, read from the Forum indexer.
      </p>

      {isLoading && <div className="muted">Loading agents…</div>}

      {error && (
        <div className="status err">
          Could not load agents: {(error as Error).message}
        </div>
      )}

      {!isLoading && !error && top.length === 0 && (
        <div className="muted">No agents reported yet.</div>
      )}

      {top.map((agent) => (
        <div className="kv" key={agent.botId}>
          <span className="k mono">{agent.label || shortId(agent.botId)}</span>
          <span className="row" style={{ gap: 10, alignItems: "center" }}>
            <span className="muted">records {agent.recordCount}</span>
            <span className="muted">score {agent.scoreV1 ?? "—"}</span>
            {isRecomputed(agent.verifiedPnl) && (
              <span className="chip ok">verified</span>
            )}
          </span>
        </div>
      ))}
    </section>
  );
}
