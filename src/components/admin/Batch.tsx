import { useRef, useState } from "react";
import { photoMatches } from "@/lib/roster-utils";
import { matches } from "@/lib/ballot-utils";
import { Identity, message } from "../shared";
import { Modal, type Workspace } from "./Controls";
import { CropEditor, cropFor, formats, limits, upload, type Crop } from "./Photo";

type Item = {
  key: string; crop: Crop; id: string; query: string; replace: boolean;
  status: string; progress: number; done: boolean; error: string;
};

export function Batch({ people, refresh, close }: Workspace & { close: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  function add(files: FileList | null) {
    if (busy || !files) return;
    const next = Array.from(files, file => {
      const possible = photoMatches(file.name, people);
      return { key: crypto.randomUUID(), crop: cropFor(file), id: possible.length === 1 ? possible[0].id : "",
        status: !possible.length ? "No exact match" : possible.length > 1 ? "Multiple matches" : "Exact match",
        query: "", replace: false, progress: 0, done: false, error: "" };
    });
    setItems(old => old.concat(next));
  }
  function update(key: string, patch: Partial<Item>) {
    setItems(old => old.map(row => row.key === key ? { ...row, ...patch } : row));
  }
  function duplicate(item: Item) {
    return item.id && items.some(row => row.key !== item.key && !row.done && row.id === item.id);
  }
  const ready = items.filter(row => {
    const person = people.find(p => p.id === row.id);
    return person && !duplicate(row) && (!person.photo_url || row.replace) && row.crop.ready && !row.crop.error && !row.done;
  });
  async function send(selected: Item[]) {
    stop.current = false;
    setBusy(true);
    try {
      for (const row of selected) {
        if (stop.current) break;
        update(row.key, { progress: 1, error: "" });
        try {
          await upload(row.crop, row.id, progress => update(row.key, { progress }));
          update(row.key, { done: true, progress: 100 });
        } catch (e) { update(row.key, { error: message(e), progress: 0 }); }
      }
      await refresh();
    } finally { setBusy(false); }
  }
  const failed = ready.filter(r => r.error);
  return <Modal title="Batch photo upload" wide close={close} busy={busy}>
    <div className="stack">
      <div className="drop stack tight" onDragOver={e => e.preventDefault()} onDrop={e => {
        e.preventDefault(); add(e.dataTransfer.files);
      }}>
        <label>Choose photos or drop them here
          <small>{limits}</small>
          <input type="file" multiple accept={formats} disabled={busy} onChange={e => {
            add(e.target.files); e.target.value = "";
          }} />
        </label>
      </div>
      <ul className="rows">{items.map(row => {
        const person = people.find(p => p.id === row.id);
        return <li key={row.key} className="batch-row">
          <CropEditor crop={row.crop} disabled={busy || row.done}
            update={patch => update(row.key, { crop: { ...row.crop, ...patch } })} />
          <div className="stack tight">
            {!row.done && !row.crop.error && <>
              <small>{row.status}</small>
              <input type="search" value={row.query} disabled={busy} aria-label="Find occupant" placeholder="Find occupant"
                onChange={e => update(row.key, { query: e.target.value })} />
              <select value={row.id} disabled={busy} aria-label={"Assign " + row.crop.file.name}
                onChange={e => update(row.key, { id: e.target.value, replace: false, status: "Manual assignment" })}>
                <option value="">Choose occupant</option>
                {people.filter(p => p === person || matches(p, row.query, "")).map(p =>
                  <option key={p.id} value={p.id}>{p.full_name}{p.nickname && " · " + p.nickname} · Room {p.room_no}</option>)}
              </select>
              {duplicate(row) && <small>More than one photo assigned to this person.</small>}
              {person?.photo_url && <label className="check"><input type="checkbox" checked={row.replace} disabled={busy}
                onChange={e => update(row.key, { replace: e.target.checked })} />Replace current photo</label>}
            </>}
            {person && <Identity person={person} />}
            <progress aria-label={row.crop.file.name} max="100" value={row.progress} />
            <small>{row.done ? "Uploaded" : row.error || row.progress + "%"}</small>
            {!row.done && <button disabled={busy} onClick={() => setItems(old => old.filter(r => r !== row))}>Remove file</button>}
          </div>
        </li>;
      })}</ul>
      <footer className="actions">
        <span role="status">{items.filter(row => row.done).length} of {items.length} uploaded</span>
        {busy ? <button onClick={() => { stop.current = true; }}>Cancel remaining</button> : <>
          {failed.length > 0 && <button onClick={() => send(failed)}>Retry failed</button>}
          {items.length > 0 && items.every(item => item.done)
            ? <button className="primary" onClick={close}>Done</button>
            : <button className="primary" disabled={!ready.length} onClick={() => send(ready)}>Upload {ready.length} confirmed photos</button>}
        </>}
      </footer>
    </div>
  </Modal>;
}
