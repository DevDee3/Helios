"use client";

import { useState } from "react";
import { useConfig } from "wagmi";
import { signMessage } from "wagmi/actions";
import { chain } from "@/lib/config";
import { nameMessage, normalizeName } from "@/lib/names";
import { type Address } from "viem";

export function SetName({ address, wallId, currentName, prompt = false, enabled }: { address: Address; wallId: bigint; currentName?: string; prompt?: boolean; enabled: boolean }) {
  const config = useConfig();
  const [value, setValue] = useState(currentName ?? "");
  const [state, setState] = useState<"idle" | "signing" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [dismissed, setDismissed] = useState(false);
  if (!enabled || dismissed) return null;
  const validation = normalizeName(value);
  async function save() {
    if (!validation.ok) { setError(validation.error); setState("error"); return; }
    const issuedAt = Math.floor(Date.now() / 1000);
    try {
      setError(""); setState("signing");
      const signature = await signMessage(config, { message: nameMessage(validation.name, address, wallId, chain.id, issuedAt) });
      setState("saving");
      const response = await fetch("/api/names", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address, name: validation.name, wallId: wallId.toString(), issuedAt, signature }) });
      const body = await response.json() as { name?: string; error?: string };
      if (!response.ok) throw new Error(body.error || "Could not save that name.");
      setValue(body.name || validation.name); setState("saved");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that name."); setState("error");
    }
  }
  return (
    <div className="set-name panel-flat">
      <div className="set-name-head"><div><h3>{prompt ? "Add a name so people know who you are" : "Your display name"}</h3><p>Optional. Shown next to your wallet on every wall. Signing is free.</p></div><button type="button" className="icon-button" aria-label="Dismiss display name" onClick={() => setDismissed(true)}>×</button></div>
      <label htmlFor={`display-name-${wallId}`}>Display name</label>
      <div className="set-name-row"><input id={`display-name-${wallId}`} value={value} onChange={(event) => { setValue(event.target.value); setState("idle"); setError(""); }} maxLength={24} autoComplete="nickname" /><button type="button" className="button" onClick={save} disabled={state === "signing" || state === "saving"}>{state === "signing" ? "Signing…" : state === "saving" ? "Saving…" : "Save name"}</button></div>
      {error && <p className="loss" role="alert">{error}</p>}
      {state === "saved" && <p className="gain" role="status">Name saved.</p>}
      {state === "idle" && value.length > 0 && !validation.ok && <p className="hint">{validation.error}</p>}
    </div>
  );
}
