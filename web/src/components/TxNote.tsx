import type { TxState } from "@/lib/hooks";

export function TxNote({ state }: { state: TxState }) {
  return (
    <p className={`txnote txnote-${state.status}`} role={state.status === "error" ? "alert" : "status"}>
      {state.status === "busy" ? `${state.step}...` : state.status === "idle" ? "" : state.message}
    </p>
  );
}
