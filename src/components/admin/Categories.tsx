import { useState } from "react";
import { GripVertical } from "lucide-react";
import { eligible, pools, voters } from "@/lib/ballot-utils";
import type { Category, Occupant } from "@/lib/types";
import { ErrorBox, request, RequestError } from "../shared";
import { Modal, Remove, useTask, type Workspace } from "./Controls";

function Edit({ category, people, counted, close, refresh }: {
  category?: Category; people: Occupant[]; counted: boolean; close: () => void; refresh: Workspace["refresh"];
}) {
  const { run, error, busy } = useTask();
  const [pool, setPool] = useState(category?.nominee_pool || "all");
  const [who, setWho] = useState(category?.voter_eligibility || "all");
  const [active, setActive] = useState(category?.is_active ?? true);
  const count = people.filter(p => eligible(p, pool)).length;
  return <Modal title={category ? "Edit category" : "Add category"} close={close} busy={busy}>
    <form className="stack" onSubmit={e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      void run(async () => {
        const title = String(fields.get("title")).trim();
        if (!title) throw new RequestError(400, "Enter a category title.");
        await request("/api/admin/categories", category ? "PATCH" : "POST", {
          id: category?.id, title, description: fields.get("description"), is_active: active,
          nominee_pool: pool, voter_eligibility: who,
        });
        close(); await refresh();
      });
    }}>
      <label>Title<input name="title" maxLength={140} required defaultValue={category?.title} readOnly={counted} /></label>
      <label>Description<textarea name="description" maxLength={400} defaultValue={category?.description} readOnly={counted} /></label>
      {counted && <small>Recorded votes protect the award title, description and eligibility. You can archive it.</small>}
      <label>Who votes?<select disabled={counted} value={who} onChange={e => setWho(e.target.value as typeof who)}>
        {Object.entries(voters).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select></label>
      <label>Who can be nominated?<select disabled={counted} value={pool} onChange={e => setPool(e.target.value as typeof pool)}>
        {Object.entries(pools).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />Active</label>
      <p role="status">{active ? voters[who] + " · " + count + " eligible nominees" : "Hidden from both ballots."}</p>
      <ErrorBox>{active && !count ? "Add eligible nominees or leave this award inactive." : error}</ErrorBox>
      <button className="primary" disabled={busy || (active && !count)}>{busy ? "Saving…" : "Save category"}</button>
    </form>
  </Modal>;
}

export function Categories({ data, people, refresh }: Workspace) {
  const [editing, setEditing] = useState<Category | "new">();
  const [remove, setRemove] = useState<Category>();
  const [note, setNote] = useState("");
  const { run, error, busy } = useTask();
  const locked = data.settings.is_open;
  const list = data.categories.map(r => r.category);
  function move(from: number, to: number) {
    if (from === to || !list[from] || locked) return;
    void run(async () => {
      const next = [...list];
      next.splice(to, 0, ...next.splice(from, 1));
      await request("/api/admin/categories", "PATCH", { reorder: next.map((c, i) => ({ id: c.id, sort_order: i + 1 })) });
      const saved = await request<{ categories: Category[] }>("/api/admin/categories");
      await refresh();
      if (saved.categories.length !== next.length || next.some((c, i) => saved.categories[i]?.id !== c.id))
        throw new RequestError(409, "The saved order changed. Review the current list and try again.");
      setNote("Moved to position " + (to + 1) + " of " + next.length);
      requestAnimationFrame(() => document.getElementById("cat-" + next[to].id)?.focus());
    });
  }
  return <div className="stack">
    <div className="between wrap"><h1>Categories</h1><button className="primary" disabled={locked} onClick={() => setEditing("new")}>Add category</button></div>
    {locked && <p>Close voting in Survey Settings to edit awards or their order.</p>}
    {note && <small role="status">{note}</small>}
    {error && <ErrorBox>{error} <button onClick={refresh}>Reload order</button></ErrorBox>}
    {!list.length && <p>No awards yet. Add the first category to get started.</p>}
    <ol className="rows panel">{list.map((c, i) => <li key={c.id} id={"cat-" + c.id} tabIndex={-1} className="between wrap"
      onDragOver={e => e.preventDefault()} onDrop={e => {
        e.preventDefault();
        const source = e.dataTransfer.getData("application/x-award");
        if (source) move(list.findIndex(item => item.id === source), i);
      }}>
      <div className="row">
        <span className="counter row" draggable={!locked && !busy} onDragStart={e => e.dataTransfer.setData("application/x-award", c.id)}>
          <GripVertical />{String(i + 1).padStart(2, "0")}</span>
        <div><strong>{c.title}</strong><small>{c.is_active ? "Active" : "Inactive"} · Voters {voters[c.voter_eligibility]} · Nominees {pools[c.nominee_pool]}</small></div>
      </div>
      <div className="actions">
        <button disabled={locked || busy || !i} onClick={() => move(i, i - 1)}>Move up</button>
        <button disabled={locked || busy || i === list.length - 1} onClick={() => move(i, i + 1)}>Move down</button>
        <button disabled={locked || busy} onClick={() => setEditing(c)}>Edit</button>
        {c.is_active && <button disabled={locked || busy} onClick={() => run(async () => {
          await request("/api/admin/categories", "PATCH", { id: c.id, is_active: false }); await refresh();
        })}>Archive</button>}
        <button disabled={locked || busy} onClick={() => setRemove(c)}>Delete</button>
      </div>
    </li>)}</ol>
    {editing && <Edit category={editing === "new" ? undefined : editing} people={people}
      counted={editing !== "new" && data.categories.some(r => r.category.id === editing.id && r.total_votes > 0)}
      close={() => setEditing(undefined)} refresh={refresh} />}
    {remove && <Remove kind="categories" item={{ ...remove, name: remove.title }} close={() => setRemove(undefined)} refresh={refresh} />}
  </div>;
}
