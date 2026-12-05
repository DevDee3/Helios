import { http } from "wagmi";
import { coinbaseWallet } from "wagmi/connectors";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { createAppKit } from "@reown/appkit/react";
import { chain, rpcUrl } from "./config";

const walletConnectProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();

const wagmiAdapter = new WagmiAdapter({
  networks: [chain],
  projectId: walletConnectProjectId || "missing-walletconnect-project-id",
  ssr: true,
  connectors: [coinbaseWallet({ appName: "Helios" })],
  transports: { [chain.id]: http(rpcUrl) } as Record<number, ReturnType<typeof http>>,
});

export const appKit = walletConnectProjectId
  ? createAppKit({
      adapters: [wagmiAdapter],
      networks: [chain],
      projectId: walletConnectProjectId,
      metadata: {
        name: "Helios",
        description: "Hold the line together on Helios.",
        url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
        icons: ["/icon.svg"],
      },
      enableInjected: false,
      enableCoinbase: false,
      features: { analytics: false },
    })
  : undefined;

export const wagmiConfig = wagmiAdapter.wagmiConfig;

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
