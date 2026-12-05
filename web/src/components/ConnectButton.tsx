"use client";

import { useEffect, useRef, useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect } from "wagmi";
import { explain } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { appKit } from "@/lib/wagmi";

export function ConnectButton({ className = "button" }: { className?: string }) {
  const { address, status } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);

  const connected = status === "connected";
  // @wagmi/connectors exposes this connector as `coinbaseWalletSDK` at runtime
  // (its connector type remains `coinbaseWallet`). Match both forms so the
  // option is available and the SDK can handle extension/mobile handoff.
  const coinbase = connectors.find(
    (connector) => connector.id === "coinbaseWalletSDK" || connector.type === "coinbaseWallet",
  );

  const openWalletConnect = () => {
    if (appKit) appKit.open({ view: "Connect", namespace: "eip155" });
  };

  const connectCoinbase = () => {
    if (coinbase) connect.mutate({ connector: coinbase }, { onSuccess: () => setOpen(false) });
  };

  return (
    <div className="connect" ref={root}>
      <button type="button" className={connected ? "button button-quiet" : className} aria-expanded={open} onClick={() => setOpen(!open)}>
        {connected ? shortAddress(address!) : "Connect wallet"}
      </button>
      {open && (
        <div className="connect-menu">
          {connected ? (
            <button type="button" onClick={() => { disconnect.mutate(); setOpen(false); }}>
              Disconnect
            </button>
          ) : (
            <>
              <button type="button" disabled={!appKit || connect.isPending} onClick={openWalletConnect}>
                WalletConnect
              </button>
              <button type="button" disabled={!coinbase || connect.isPending} onClick={connectCoinbase}>
                Coinbase Wallet
              </button>
            </>
          )}
          {connect.error && <p role="alert">{explain(connect.error)}</p>}
        </div>
      )}
    </div>
  );
}
