"use client";

import { useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { arcTestnet } from "@/lib/chain";
import { FORUM } from "@/lib/forum";
import { grantSessionKey, runPullCreditViaSessionKey } from "@/lib/sessionKey";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function SessionKeyPanel() {
  const { isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();

  const [serialized, setSerialized] = useState<string | null>(null);
  const [sessionAddr, setSessionAddr] = useState<string | null>(null);
  const [userOpHash, setUserOpHash] = useState<string | null>(null);
  const [busy, setBusy] = useState<"grant" | "run" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scanUrl = `${arcTestnet.blockExplorers.default.url}/tx/${userOpHash}`;

  async function onGrant() {
    if (!walletClient) return;
    setBusy("grant");
    setError(null);
    setUserOpHash(null);
    try {
      const res = await grantSessionKey(walletClient);
      setSerialized(res.serialized);
      setSessionAddr(res.sessionAccountAddress);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function onRun() {
    if (!serialized) return;
    setBusy("run");
    setError(null);
    try {
      const hash = await runPullCreditViaSessionKey(serialized, "0.1");
      setUserOpHash(hash);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel">
      <div className="eyebrow">Session keys</div>
      <h2>Scoped agent authority</h2>
      <p className="sub">
        Grant an ERC-4337 session key (ZeroDev Kernel) so an agent can call the
        Covenant Account without you signing each transaction — bounded by a
        call policy and a 1-hour expiry.
      </p>

      <div className="row">
        <button
          className="btn"
          onClick={onGrant}
          disabled={!isConnected || !walletClient || busy !== null}
        >
          {busy === "grant" ? "Granting…" : "Grant scoped session key"}
        </button>
        <button
          className="btn ghost"
          onClick={onRun}
          disabled={!serialized || busy !== null}
        >
          {busy === "run"
            ? "Sending userOp…"
            : "Run agent action — pullCredit 0.1 USDC (no owner signature)"}
        </button>
      </div>

      {sessionAddr && (
        <div style={{ marginTop: 16 }}>
          <div className="kv">
            <span className="k">Session account</span>
            <span className="mono">{short(sessionAddr)}</span>
          </div>
          <div className="kv">
            <span className="k">Target</span>
            <span className="mono">{short(FORUM.demoVault)}</span>
          </div>
          <div className="kv">
            <span className="k">Scope</span>
            <span>
              <span className="chip ok">pullCredit</span>{" "}
              <span className="chip ok">returnCapital</span>{" "}
              <span className="chip warn">expires 1h</span>
            </span>
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            No paymaster on Arc — the session account must hold a little USDC
            for gas before the agent action can land.
          </p>
        </div>
      )}

      {userOpHash && (
        <div className="kv" style={{ marginTop: 12 }}>
          <span className="k">userOp</span>
          <a className="mono" href={scanUrl} target="_blank" rel="noreferrer">
            {short(userOpHash)}
          </a>
        </div>
      )}

      <div className={`status${error ? " err" : userOpHash ? " ok" : ""}`}>
        {error
          ? error
          : !isConnected
            ? "Connect a wallet to grant a session key."
            : userOpHash
              ? "Agent action sent via session key — no owner signature."
              : serialized
                ? "Session key granted. Run the agent action."
                : ""}
      </div>
    </section>
  );
}
