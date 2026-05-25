import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { arcTestnet, ARC_RPC_URL } from "./chain";

export const wagmiConfig = createConfig({
  chains: [arcTestnet],
  connectors: [injected()],
  transports: { [arcTestnet.id]: http(ARC_RPC_URL) },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
