import { useEffect, useState, type RefObject } from "react";
import type { AdminResultsPayload, SurveySettings } from "@/lib/types";
import { awards, eligible, labelsFor } from "@/lib/ballot-utils";
import { ErrorBox, request, RequestError } from "../shared";
import { Modal, useTask, type Workspace } from "./Controls";
import { Export } from "./Results";

function Reset({ data, refresh, close }: Pick<Workspace, "data" | "refresh"> & { close: () => void }) {
  const [preview] = useState(data);
  const [confirmation, setConfirmation] = useState("");
  const [blocked, setBlocked] = useState(false);
  const { busy, error, run } = useTask();
  const count = preview.summary.total_submissions;
  async function reset() {
    const current = await request<AdminResultsPayload>("/api/admin/results");
    if (current.settings.is_open || current.settings.run_id !== preview.settings.run_id || current.summary.total_submissions !== count) {
      setBlocked(true);
      await refresh();
      throw new RequestError(409, "Voting status or response count changed. Cancel and review the current results.");
    }
    setBlocked(true);
    try {
      const result = await request<{ ok: boolean; settings: SurveySettings }>("/api/admin/reset-votes", "POST", { confirm: confirmation });
      if (!result.ok || result.settings.is_open || result.settings.run_id === current.settings.run_id) throw new Error();
      close();
    } catch {
      throw new RequestError(500, "Reset could not be confirmed. Check the refreshed results and survey status before proceeding.");
    } finally { await refresh(); }
  }
  return <Modal title="Reset votes?" close={close} busy={busy}>
    <div className="stack">
      <strong>{preview.settings.semester_label} · {count} responses</strong>
      <p>This permanently deletes every response and vote. Saved ballots expire. The roster, photos, awards and settings stay in place. Voting stays closed.</p>
      <Export data={preview} />
      <label>Type RESET to confirm<input autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      <ErrorBox>{error}</ErrorBox>
      <button disabled={blocked || busy || confirmation !== "RESET"} className="primary" onClick={() => run(reset)}>
        {busy ? "Resetting…" : "Delete " + count + " responses"}</button>
    </div>
  </Modal>;
}

export function Settings({ data, people, refresh, dirty, showMissing }: Workspace & {
  dirty: RefObject<boolean>; showMissing: () => void;
}) {
  const s = data.settings;
  const [openReset, setOpenReset] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<SurveySettings | null>(null);
  const [roomText, setRoomText] = useState<string | null>(null);
  const form = draft || s;
  const { busy, error, run } = useTask();
  const active = people.filter(p => p.is_active);
  const missing = active.filter(p => !p.photo_url).length;
  const ambiguous = [...labelsFor(active).values()].filter(p => p.ambiguous).length;
  const categories = data.categories.map(r => r.category);
  const freshman = awards(categories, "freshman").length;
  const bigbrod = awards(categories, "bigbrod").length;
  const empty = categories.filter(c => c.is_active && !active.some(p => eligible(p, c.nominee_pool)));
  const invalidRoom = active.some(p => !s.rooms.includes(p.room_no));
  const blocked = !freshman || !bigbrod || !!empty.length || !!ambiguous || invalidRoom;
  const changed = !!draft || roomText !== null;
  useEffect(() => {
    dirty.current = changed;
    function leave(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true; }
    if (changed) window.addEventListener("beforeunload", leave);
    return () => { dirty.current = false; window.removeEventListener("beforeunload", leave); };
  }, [changed, dirty]);
  async function patch(fields: Partial<SurveySettings>) {
    setNote("");
    await request("/api/admin/settings", "PATCH", fields);
    if (fields.enable_second_choice === undefined) {
      setDraft(null); setRoomText(null);
    }
    await refresh();
    setNote("Settings saved.");
  }
  function update(fields: Partial<SurveySettings>) { setDraft({ ...form, ...fields }); setNote(""); }
  return <div className="stack settings">
    <h1>Survey Settings</h1>
    <form className="panel stack" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        const rooms = (roomText ?? s.rooms.join(", ")).split(",").map(r => r.trim());
        if (rooms.length > 50 || rooms.some(r => !r || r.length > 20) || new Set(rooms).size !== rooms.length)
          throw new RequestError(400, "Enter 1–50 distinct rooms, each up to 20 characters.");
        if (!form.title.trim() || !form.semester_label.trim()) throw new RequestError(400, "Enter the title and semester.");
        if (active.some(p => !rooms.includes(p.room_no))) throw new RequestError(400, "Keep every room used by active occupants.");
        await patch({ title: form.title, semester_label: form.semester_label, welcome_message: form.welcome_message,
          disclaimer: form.disclaimer, ...(!s.is_open && { rooms }) });
      });
    }}>
      <h2>Event details</h2>
      <label>Title<input required maxLength={160} value={form.title} onChange={e => update({ title: e.target.value })} /></label>
      <label>Semester<input required maxLength={80} value={form.semester_label} onChange={e => update({ semester_label: e.target.value })} /></label>
      <label>Welcome message<textarea maxLength={1000} value={form.welcome_message} onChange={e => update({ welcome_message: e.target.value })} /></label>
      <label>Disclaimer<textarea maxLength={500} value={form.disclaimer} onChange={e => update({ disclaimer: e.target.value })} /></label>
      <label>Rooms, separated by commas<input required disabled={s.is_open} value={roomText ?? s.rooms.join(", ")}
        onChange={e => { setRoomText(e.target.value); setNote(""); }} /></label>
      {s.is_open && <small>Close voting to change rooms.</small>}
      <button className="primary start" disabled={!changed || busy}>{busy ? "Saving…" : "Save settings"}</button>
    </form>
    <ErrorBox>{error}</ErrorBox>{note && <p role="status">{note}</p>}
    <section className="panel stack">
      <h2>Voting · {s.is_open ? "Open" : "Closed"}</h2>
      <div className="stack tight">
        <label className="check">
          <input type="checkbox" role="switch" checked={s.enable_second_choice} disabled={busy}
            aria-describedby="scoring-help" onChange={e => {
              const enabled = e.currentTarget.checked;
              void run(() => patch({ enable_second_choice: enabled }));
            }} />
          <strong>2-choice weighted voting</strong>
        </label>
        <small id="scoring-help">When enabled, voters can choose up to 2 nominees. The first earns 2 points and
          the optional second earns 1 point. When disabled, voters choose one nominee and results count only
          first choices, one vote each. Second choices stay on file and count again if you re-enable weighting.</small>
      </div>
      <div className="stack tight">
        <strong>One ballot per verified email</strong>
        <small>Voters verify their email with a six-digit code. The database blocks repeat ballots for that address.
          Each voter automatically gets an email receipt with their selections.</small>
      </div>
      <p>Freshman · {freshman} awards<br />Bigbrod · {bigbrod} awards</p>
      {(!freshman || !bigbrod) && <ErrorBox>Each role needs at least one award.</ErrorBox>}
      {empty.length > 0 && <ErrorBox>No eligible nominees for {empty.map(c => c.title).join(", ")}.</ErrorBox>}
      {!!ambiguous && <ErrorBox>{ambiguous} occupants need distinguishing nicknames.</ErrorBox>}
      {invalidRoom && <ErrorBox>Check the room assignments in the roster.</ErrorBox>}
      {!!missing && <button className="start" onClick={showMissing}>Review missing photos ({missing})</button>}
      {changed && <small>Save your changes before changing voting status.</small>}
      <button className="start primary" disabled={busy || changed || (!s.is_open && blocked)} onClick={() => run(async () => {
        if (s.is_open && !confirm("Close voting? In-progress ballots cannot submit until voting reopens.")) return;
        await patch({ is_open: !s.is_open });
      })}>{s.is_open ? "Close voting" : "Open voting"}</button>
    </section>
    <section className="panel stack reset">
      <h2>Reset votes</h2>
      <p>{s.semester_label} · {data.summary.total_submissions} responses. Resetting permanently deletes the votes and starts a new run.</p>
      {s.is_open && <small>Close voting first.</small>}
      <div className="actions"><Export data={data} />
        <button disabled={busy || s.is_open || changed} onClick={() => setOpenReset(true)}>Reset votes</button>
      </div>
    </section>
    {openReset && <Reset data={data} refresh={refresh} close={() => setOpenReset(false)} />}
  </div>;
}
