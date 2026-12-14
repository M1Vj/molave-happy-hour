import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ErrorBox, message, request, RequestError } from "../shared";
import type { AdminResultsPayload, Occupant } from "@/lib/types";

export type Workspace = {
  data: AdminResultsPayload;
  people: Occupant[];
  refresh: () => Promise<void>;
};

export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (e) { setError(message(e)); }
    finally { running.current = false; setBusy(false); }
  }
  return { busy, error, run, setError };
}
export function Modal({ title, children, close, busy, wide }: {
  title: string; children: ReactNode; close: () => void; busy?: boolean; wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className={wide ? "bulk" : ""} aria-labelledby={id} ref={dialog}
    onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <header className="between"><h2 id={id}>{title}</h2><button disabled={busy} onClick={close}>Cancel</button></header>
    {children}
  </dialog>;
}

export function Remove({ item, kind, close, refresh }: {
  item: { id: string; name: string; is_active: boolean }; kind: "occupants" | "categories";
  close: () => void; refresh: Workspace["refresh"];
}) {
  const [archive, setArchive] = useState(false);
  const { run, busy, error } = useTask();
  return <Modal title={archive ? "Keep voting history" : "Delete " + item.name + "?"} close={close} busy={busy}>
    <div className="stack">
      <p>{archive ? "Votes reference this record. Archiving preserves its results." : "This permanently removes the record."}</p>
      <ErrorBox>{error}</ErrorBox>
      {(!archive || item.is_active) && <button className="primary" disabled={busy} onClick={() => run(async () => {
        try {
          if (archive) await request("/api/admin/" + kind, "PATCH", { id: item.id, is_active: false });
          else await request("/api/admin/" + kind + "?id=" + encodeURIComponent(item.id), "DELETE");
        } catch (e) {
          if (e instanceof RequestError && e.status === 409 && e.hasVotes) { setArchive(true); return; }
          throw e;
        }
        close();
        await refresh();
      })}>{archive ? "Archive" : "Delete"}</button>}
    </div>
  </Modal>;
}
