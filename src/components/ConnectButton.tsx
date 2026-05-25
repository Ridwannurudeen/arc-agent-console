"use client";

import {
  useAccount,
  useConnect,
  useDisconnect,
  useChainId,
  useSwitchChain,
} from "wagmi";
import { injected } from "wagmi/connectors";
import { arcTestnet, ARC_CHAIN_ID } from "@/lib/chain";

function short(a?: string) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

export function ConnectButton() {
  const { address, isConnected } = useAccount();
  const { connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();

  if (!isConnected) {
    return (
      <button
        className="btn"
        disabled={isPending}
        onClick={() => connect({ connector: injected() })}
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }

  if (chainId !== ARC_CHAIN_ID) {
    return (
      <button
        className="btn"
        onClick={() => switchChain({ chainId: arcTestnet.id })}
      >
        Switch to Arc
      </button>
    );
  }

  return (
    <span className="row" style={{ alignItems: "center" }}>
      <span className="chip ok mono">{short(address)}</span>
      <button className="btn ghost" onClick={() => disconnect()}>
        Disconnect
      </button>
    </span>
  );
}
