"use client";

import { useConnection } from "wagmi";
import { shortAddress } from "@/lib/format";
import { appKit } from "@/lib/wagmi";

export function ConnectButton({ className = "button" }: { className?: string }) {
  const { address, status } = useConnection();
  const connected = status === "connected";

  const openWalletModal = () => {
    appKit?.open({ view: connected ? "Account" : "Connect", namespace: "eip155" });
  };

  return (
    <button type="button" className={connected ? "button button-quiet" : className} onClick={openWalletModal}>
      {connected ? shortAddress(address!) : "Connect wallet"}
    </button>
  );
}
