import { http, createConfig } from "wagmi";
import { baseAccount, injected } from "wagmi/connectors";
import { chain, isLocal, rpcUrl } from "./config";

export const wagmiConfig = createConfig({
  chains: [chain],
  // Browser wallets are discovered automatically; Base Account covers people without one.
  connectors: isLocal ? [injected()] : [injected(), baseAccount({ appName: "Helios" })],
  transports: { [chain.id]: http(rpcUrl) } as Record<number, ReturnType<typeof http>>,
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
