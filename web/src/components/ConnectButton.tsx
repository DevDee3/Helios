"use client";

import { useEffect, useRef, useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect } from "wagmi";
import { explain } from "@/lib/errors";
import { shortAddress } from "@/lib/format";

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

  // Once named wallets are discovered, the generic "Injected" entry is a duplicate.
  const named = connectors.filter((c) => c.id !== "injected");
  const options = named.some((c) => c.type === "injected") ? named : connectors;
  const connected = status === "connected";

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
            options.map((connector) => (
              <button
                type="button"
                key={connector.uid}
                disabled={connect.isPending}
                onClick={() => connect.mutate({ connector }, { onSuccess: () => setOpen(false) })}
              >
                {connector.name === "Injected" ? "Browser wallet" : connector.name}
              </button>
            ))
          )}
          {connect.error && <p role="alert">{explain(connect.error)}</p>}
        </div>
      )}
    </div>
  );
}
