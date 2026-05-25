import { ConnectButton } from "@/components/ConnectButton";
import { SessionKeyPanel } from "@/components/SessionKeyPanel";
import { X402Panel } from "@/components/X402Panel";
import { VaultPanel } from "@/components/VaultPanel";
import { AgentsPanel } from "@/components/AgentsPanel";

export default function Home() {
  return (
    <main className="wrap">
      <header
        className="row"
        style={{
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
        }}
      >
        <div>
          <div className="eyebrow">Arc · agentic frontend</div>
          <h1 style={{ margin: "4px 0 0", fontSize: 26 }}>Arc Agent Console</h1>
        </div>
        <ConnectButton />
      </header>

      <p className="sub" style={{ maxWidth: 720 }}>
        A React/Next + wagmi/viem console that wires two agent-economy rails
        onto{" "}
        <a href="https://forum.gudman.xyz" target="_blank" rel="noopener">
          Forum&apos;s
        </a>{" "}
        live Arc primitives: <strong>x402</strong> pay-per-call (client-side,
        gasless EIP-3009 USDC) and <strong>ERC-4337 session keys</strong>{" "}
        (ZeroDev Kernel, scoped) so an agent operates a Covenant Account without
        per-tx signatures. Chain: Arc testnet <code>5042002</code>.
      </p>

      <div className="grid" style={{ marginTop: 24 }}>
        <SessionKeyPanel />
        <X402Panel />
        <VaultPanel />
        <AgentsPanel />
      </div>

      <p className="muted" style={{ marginTop: 32 }}>
        Built on ArcOSS primitives via the <code>forum-arc</code> SDK ·
        escrow/credit (CovenantVault) · yield routing (CapitalRouter) ·
        prediction markets (SlashMarket) · identity (TrackRecordV2). No new
        contracts — this is a frontend over what&apos;s already live on Arc.
      </p>
    </main>
  );
}
