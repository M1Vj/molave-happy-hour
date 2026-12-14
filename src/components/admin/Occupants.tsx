import { useState } from "react";
import { labelsFor, matches, natural, roles } from "@/lib/ballot-utils";
import type { Occupant } from "@/lib/types";
import { ErrorBox, Portrait, request, RequestError, SearchBox } from "../shared";
import { Modal, Remove, useTask, type Workspace } from "./Controls";
import { Import } from "./Import";
import { Batch } from "./Batch";
import { CropEditor, cropFor, formats, limits, upload, type Crop } from "./Photo";

function Editor({ person, data, people, refresh, close }: Workspace & { person?: Occupant; close: () => void }) {
  const { busy, error, run } = useTask();
  const [photo, setPhoto] = useState(person?.photo_url ?? null);
  const [crop, setCrop] = useState<Crop>();
  const [form, setForm] = useState({
    full_name: person?.full_name || "", nickname: person?.nickname || "", room_no: person?.room_no || "",
    role: person?.role || "", is_active: person?.is_active ?? true,
  });
  const identities = [...people.filter(p => p.id !== person?.id && p.is_active), form];
  const ambiguous = form.is_active && labelsFor(identities).get(form)?.ambiguous;
  const counted = person && data.categories.some(r => r.breakdown.some(p => p.occupant_id === person.id));
  return <Modal title={person ? "Edit occupant" : "Add occupant"} close={close} busy={busy}>
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        if (!form.full_name.trim()) throw new RequestError(400, "Enter a full name.");
        let url = photo;
        if (crop) {
          url = await upload(crop);
          setPhoto(url); setCrop(undefined);
        }
        await request("/api/admin/occupants", person ? "PATCH" : "POST", {
          ...form, nickname: form.nickname.trim() || null, id: person?.id, photo_url: url,
        });
        close(); await refresh();
      });
    }}>
      <label>Full name<input required maxLength={120} value={form.full_name}
        onChange={e => setForm({ ...form, full_name: e.target.value })} /></label>
      <label>Nickname<input maxLength={60} value={form.nickname}
        onChange={e => setForm({ ...form, nickname: e.target.value })} /></label>
      <label>Room<select required value={form.room_no} onChange={e => setForm({ ...form, room_no: e.target.value })}>
        <option value="">Choose room</option>
        {[...data.settings.rooms].sort(natural).map(room => <option key={room}>{room}</option>)}
      </select></label>
      <label>Role<select required value={form.role} disabled={counted} onChange={e => setForm({ ...form, role: e.target.value })}>
        <option value="">Choose role</option>{Object.entries(roles).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select></label>
      {counted && <small>Votes have been recorded for this occupant. Role changes are locked.</small>}
      <label className="check"><input type="checkbox" checked={form.is_active}
        onChange={e => setForm({ ...form, is_active: e.target.checked })} />Active</label>
      {ambiguous && <ErrorBox>Another occupant has the same visible identity. Add a distinguishing nickname.</ErrorBox>}
      {photo && !crop && <Portrait person={{ ...form, full_name: form.full_name || "?", photo_url: photo }} size={128} />}
      <label>{photo ? "Replace photo" : "Add photo"}<small>{limits}</small>
        <input type="file" accept={formats} onChange={e => {
          const file = e.target.files?.[0]; if (file) setCrop(cropFor(file)); e.target.value = "";
        }} />
      </label>
      {crop && <CropEditor crop={crop} update={patch => setCrop({ ...crop, ...patch })} />}
      {(photo || crop) && <button type="button" onClick={() => {
        if (crop) setCrop(undefined);
        else if (confirm("Remove this photo when you save?")) setPhoto(null);
      }}>{crop ? "Discard new photo" : "Remove photo"}</button>}
      <ErrorBox>{error}</ErrorBox>
      <button className="primary" disabled={busy || ambiguous || (crop && !crop.ready)}>{busy ? "Saving…" : "Save occupant"}</button>
    </form>
  </Modal>;
}

export function Occupants(props: Workspace & { missing: boolean }) {
  const { data, people, refresh } = props;
  const [query, setQuery] = useState("");
  const [room, setRoom] = useState("");
  const [role, setRole] = useState("");
  const [missing, setMissing] = useState(props.missing);
  const [modal, setModal] = useState<"new" | "import" | "photos" | Occupant>();
  const [remove, setRemove] = useState<Occupant>();
  const { busy, error, run } = useTask();
  const locked = data.settings.is_open;
  const list = people.filter(p => matches(p, query, room) && (!role || role === p.role) && (!missing || !p.photo_url));
  const close = () => setModal(undefined);
  return <div className="stack">
    <div className="between wrap">
      <h1>Occupants &amp; Photos</h1>
      <div className="actions">
        <button disabled={locked} className="primary" onClick={() => setModal("new")}>Add occupant</button>
        <button disabled={locked} onClick={() => setModal("import")}>Paste CSV</button>
        <button onClick={() => setModal("photos")}>Upload photos</button>
      </div>
    </div>
    {locked && <p>Close voting in Survey Settings to change the roster.</p>}
    <div className="actions roster-filter">
      <SearchBox value={query} change={setQuery} />
      <select aria-label="Filter by room" value={room} onChange={e => setRoom(e.target.value)}>
        <option value="">All rooms</option>{[...data.settings.rooms].sort(natural).map(r => <option key={r} value={r}>Room {r}</option>)}
      </select>
      <select aria-label="Filter by role" value={role} onChange={e => setRole(e.target.value)}>
        <option value="">All roles</option>{Object.entries(roles).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      <button aria-pressed={missing} onClick={() => setMissing(!missing)}>Missing photos ({people.filter(p => !p.photo_url).length})</button>
    </div>
    <ErrorBox>{error}</ErrorBox>
    <small role="status">{list.length} of {people.length} occupants</small>
    {!list.length && <p>{people.length ? "No matches. Check your filters." : "Add an occupant or paste your roster to get started."}</p>}
    <ul className="rows panel">{list.map(p => <li key={p.id} className="between wrap">
      <div className="row"><Portrait person={p} size={48} />
        <div><strong>{p.full_name}{p.nickname && " · " + p.nickname}</strong>
          <small>Room {p.room_no} · {roles[p.role]} · {p.is_active ? "Active" : "Inactive"}</small></div>
      </div>
      <div className="actions">
        <button disabled={locked || busy} onClick={() => setModal(p)}>Edit</button>
        {p.is_active && <button disabled={locked || busy} onClick={() => run(async () => {
          await request("/api/admin/occupants", "PATCH", { id: p.id, is_active: false }); await refresh();
        })}>Archive</button>}
        <button disabled={locked || busy} onClick={() => setRemove(p)}>Delete</button>
      </div>
    </li>)}</ul>
    {modal === "import" ? <Import {...props} close={close} /> : modal === "photos" ? <Batch {...props} close={close} /> :
      modal && <Editor {...props} person={modal === "new" ? undefined : modal} close={close} />}
    {remove && <Remove kind="occupants" item={{ ...remove, name: remove.full_name }} close={() => setRemove(undefined)} refresh={refresh} />}
  </div>;
}
