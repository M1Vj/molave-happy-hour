import { useState } from "react";
import { parseRoster } from "@/lib/roster-utils";
import { ErrorBox, request, RequestError } from "../shared";
import { Modal, useTask, type Workspace } from "./Controls";

export function Import({ people, data, refresh, close }: Workspace & { close: () => void }) {
  const [text, setText] = useState("");
  const [excluded, setExcluded] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const { run, busy, error } = useTask();
  const rows = parseRoster(text, data.settings.rooms, people);
  const included = rows.filter(r => !excluded.includes(r.line));
  const valid = included.filter(r => !r.issue && !r.duplicate);
  const blocked = included.length !== valid.length || valid.length > 120;
  return <Modal title="Paste CSV" close={close} wide busy={busy}>
    <div className="stack">
      <label>Paste comma- or tab-separated rows
        <textarea rows={6} value={text} disabled={busy} onChange={e => {
          setText(e.target.value); setExcluded([]); setNote("");
        }} placeholder={'full_name,nickname,room_no,role\n"Rivera, Alex",Lex,4,freshman'} />
      </label>
      <small>Use full_name,nickname,room_no,role. Check or exclude flagged rows. Import up to 120 at a time.</small>
      {rows.length > 0 && <div className="scroll-table"><table>
        <caption>Preview</caption><thead><tr>{["Include", "Line", "Name", "Nickname", "Room", "Role", "Check"].map(t => <th key={t}>{t}</th>)}</tr></thead>
        <tbody>{rows.map(({ line, item, issue, duplicate }) => <tr key={line}>
          <td><label className="check"><input type="checkbox" aria-label={"Include line " + line} checked={!excluded.includes(line)}
            disabled={busy} onChange={e => setExcluded(e.target.checked ? excluded.filter(n => n !== line) : [...excluded, line])} /></label></td>
          <td>{line}</td><td>{item.full_name}</td><td>{item.nickname}</td><td>{item.room_no}</td><td>{item.role}</td>
          <td>{issue || (duplicate ? "Possible duplicate" : "Ready")}</td>
        </tr>)}</tbody>
      </table></div>}
      {blocked && <p>Correct or exclude flagged rows and keep the import to 120 occupants.</p>}
      <ErrorBox>{error}</ErrorBox><span role="status">{note}</span>
      <button disabled={busy || blocked || !valid.length} className="primary" onClick={() => run(async () => {
        const count = valid.length;
        try {
          const response = await request<{ occupants: unknown[] }>("/api/admin/occupants", "POST", { bulk: valid.map(r => r.item) });
          if (response.occupants.length !== count) throw new RequestError(409, "Check the refreshed roster before retrying.");
          setNote(count + " imported · " + excluded.length + " skipped · 0 failed");
          setText(""); setExcluded([]);
        } catch (e) {
          setNote(excluded.length + " skipped · " + count + " unconfirmed. Check the refreshed roster before retrying.");
          throw e;
        } finally { await refresh(); }
      })}>{busy ? "Importing…" : "Import " + valid.length + " occupants"}</button>
    </div>
  </Modal>;
}
