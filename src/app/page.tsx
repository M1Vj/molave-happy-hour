"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, LockKeyhole } from "lucide-react";
import { ErrorBox, Loading, request, RequestError } from "@/components/shared";
import { Profile } from "@/components/voter/Profile";
import { Picker, type Filter } from "@/components/voter/Picker";
import { Review } from "@/components/voter/Review";
import { awards, decodeDraft, encodeDraft, reconcile, type Ballot, type Profile as Details } from "@/lib/ballot-utils";
import type { PublicSurveyData } from "@/lib/types";

const draftKey = "molave.ballot.v1";
const storageWarning = "Progress is only available in this tab.";
const getSurvey = () => request<PublicSurveyData>("/api/survey");
type Screen = "entry" | "profile" | "review" | "done" | "duplicate" | "closed" | "edit" | "pick";
type Route = { screen: Screen; step: string };

export default function Voting() {
  const [data, setData] = useState<PublicSurveyData>();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [route, setRoute] = useState<Route>({ screen: "entry", step: "" });
  const [draft, setDraft] = useState<ReturnType<typeof decodeDraft>>(null);
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [save, setSave] = useState(false);
  const [warning, warn] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const lastAdvance = useRef(0);
  const token = useRef("");
  const filters = useRef<Record<string, Filter>>({});
  const returnTo = useRef("");
  const session = useRef("");
  const { screen, step } = route;
  const settings = data?.settings;
  const categories = awards(data?.categories || [], ballot?.role || "");
  function go(screen: Screen, step = "", replace = false) {
    const next = { screen, step };
    const previous = history.state?.molave;
    const parent = previous?.session === session.current
      ? (replace ? previous.parent : { screen: previous.screen, step: previous.step })
      : undefined;
    const state = { ...history.state, molave: { session: session.current, ...next, parent } };
    if (replace) history.replaceState(state, "");
    else history.pushState(state, "");
    setRoute(next);
    setError("");
  }
  function discard() {
    try { localStorage.removeItem(draftKey); }
    catch { warn("Couldn’t remove saved progress. Clear this site’s data on shared devices."); }
    setDraft(null);
  }
  async function load() {
    setLoadFailed(false);
    setLoading(true);
    try {
      const fresh = await getSurvey();
      const sameRun = data?.settings.run_id === fresh.settings.run_id;
      setData(fresh);
      if (!session.current || !sameRun) {
        session.current = crypto.randomUUID();
        token.current = "";
        filters.current = {};
        setBallot(null);
        setSave(false);
        try {
          const raw = localStorage.getItem(draftKey);
          const saved = raw ? decodeDraft(fresh, raw) : null;
          setDraft(saved);
          if (raw && !saved) discard();
        } catch { warn(storageWarning); }
      }
      if (!fresh.settings.is_open) go("closed", "", true);
      else if (sameRun && ballot) {
        const next = reconcile(fresh, ballot);
        setBallot(next);
        go(!fresh.settings.rooms.includes(next.room) ? "entry" : next.step === "review" ? "review" : "pick", next.step, true);
      } else go("entry", "", true);
    } catch { setLoadFailed(true); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void load();
    history.scrollRestoration = "manual";
    const pop = (event: PopStateEvent) => {
      const target = event.state?.molave;
      if (locked.current || !target || target.session !== session.current) return;
      setError("");
      lastAdvance.current = 0;
      setRoute({ screen: target.screen, step: target.step });
    };
    window.addEventListener("popstate", pop);
    return () => { window.removeEventListener("popstate", pop); history.scrollRestoration = "auto"; };
    // Load once. Explicit retries use the current ballot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (loading) return;
    if (screen === "review" && returnTo.current) {
      const button = document.getElementById("edit-" + returnTo.current);
      returnTo.current = "";
      if (button) { button.focus(); return; }
    }
    if (screen !== "pick" && screen !== "edit") window.scrollTo(0, 0);
    document.querySelector("h1")?.focus({ preventScroll: true });
  }, [route, loading, screen]);
  useEffect(() => {
    if (!data || !ballot || !save || !data.settings.is_open) return;
    try {
      localStorage.setItem(draftKey, encodeDraft(data, { ...ballot, step: screen === "pick" ? step : ballot.step }));
    } catch { warn(storageWarning); }
  }, [ballot, data, save, screen, step]);

  function start(profile: Details, persist: boolean) {
    const previous = ballot || { answers: {}, order: [], step: "" };
    const next = reconcile(data!, { ...previous, ...profile });
    const dropped = Object.keys(previous.answers).length - Object.keys(next.answers).length;
    if (dropped && !confirm("Changing role will remove " + dropped + " answer(s). Continue?")) return;
    if (!persist && save) discard();
    setSave(persist);
    const first = awards(data!.categories, profile.role).find(c => !next.answers[c.id]);
    next.step = first?.id || "review";
    if (ballot?.role !== profile.role) filters.current = {};
    setBallot(next);
    if (screen === "profile" && !first) {
      returnTo.current = "profile";
      if (history.state?.molave?.parent?.screen === "review") { history.back(); return; }
    }
    go(first ? "pick" : "review", next.step, screen === "profile");
  }
  function previous() {
    lastAdvance.current = 0;
    const index = categories.findIndex(c => c.id === step);
    const target = screen === "review" ? categories.at(-1) : categories[index - 1];
    const parent = history.state?.molave?.parent;
    if (parent && parent.screen === (target ? "pick" : "entry") && parent.step === (target?.id || "")) {
      history.back();
    } else go(target ? "pick" : "entry", target?.id, true);
  }
  function finish(result: "done" | "duplicate") {
    session.current = crypto.randomUUID();
    if (result === "done") discard();
    setBallot(null);
    setSave(false);
    filters.current = {};
    go(result, "", true);
  }
  async function submit() {
    if (!ballot || locked.current || !settings) return;
    if (error && settings.allow_multiple_submissions &&
        !confirm("The previous request may have been received. Retrying could submit twice. Continue?")) return;
    locked.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      const fresh = await getSurvey();
      if (fresh.settings.run_id !== settings.run_id) {
        discard();
        setBallot(null);
        setData(fresh);
        session.current = crypto.randomUUID();
        token.current = "";
        go(fresh.settings.is_open ? "entry" : "closed", "", true);
        warn("A new survey has started. Please start a new ballot.");
        return;
      }
      setData(fresh);
      if (!fresh.settings.is_open) { go("closed", "", true); return; }
      const next = reconcile(fresh, { ...ballot, step: "review" });
      setBallot(next);
      const current = awards(fresh.categories, next.role);
      if (!fresh.settings.rooms.includes(next.room)) { go("entry", "", true); warn("Choose a current room."); return; }
      if (!current.length || current.some(c => !next.answers[c.id] || !categories.some(old => old.id === c.id && old.title === c.title)) ||
          current.length !== categories.length || fresh.settings.allow_multiple_submissions !== settings.allow_multiple_submissions) {
        setError("The ballot changed. Check your answers again before submitting."); return;
      }
      const key = "molave.device." + settings.run_id;
      token.current ||= crypto.randomUUID();
      if (!settings.allow_multiple_submissions) {
        try { token.current = localStorage.getItem(key) || token.current; localStorage.setItem(key, token.current); }
        catch { warn(storageWarning); }
      }
      const votes = current.map(c => ({ category_id: c.id, occupant_id: next.answers[c.id] }));
      sent = true;
      const receipt = await request<{ ok: boolean; votes_recorded: number }>("/api/vote", "POST",
        { voter_token: token.current, voter_role: next.role, room_no: next.room, votes });
      if (!receipt.ok || receipt.votes_recorded !== votes.length) throw new Error();
      finish("done");
    } catch (e) {
      if (e instanceof RequestError && e.status === 409) finish("duplicate");
      else if (e instanceof RequestError && e.status === 403) {
        setData(current => current && { ...current, settings: { ...current.settings, is_open: false } });
        go("closed", "", true);
      }
      else if (e instanceof RequestError && e.status === 400) setError(e.message);
      else setError(sent ? "We couldn’t confirm your submission. Check your connection before retrying." : "We couldn’t check the ballot. Try again.");
    } finally { setBusy(false); locked.current = false; }
  }

  if (loading) return <main id="main" className="entry"><Loading /></main>;
  if (loadFailed || !data || !settings) return <main id="main" className="entry stack"><h1>We couldn’t load the ballot</h1><button onClick={load}>Retry</button></main>;
  const notice = warning && <div role="status" className="notice">{warning}</div>;
  const current = categories.find(c => c.id === step);
  if (settings.is_open && ballot && current && (screen === "pick" || screen === "edit")) {
    const editing = screen === "edit";
    function review() {
      returnTo.current = step;
      if (history.state?.molave?.parent?.screen === "review") history.back();
      else go("review", "review", true);
    }
    return <>{notice}<Picker key={step} ballot={{ ...ballot, step }} data={data} categories={categories} editing={editing}
      retry={load} back={editing ? review : previous} initial={editing ? undefined : filters.current[step]}
      remember={state => { if (!editing) filters.current[step] = state; }}
      choose={id => {
        lastAdvance.current = 0;
        setBallot({ ...ballot, step, answers: { ...ballot.answers, [step]: id } });
      }}
      advance={id => {
        if (!editing && Date.now() - lastAdvance.current < 350) return;
        lastAdvance.current = editing ? 0 : Date.now();
        const next = editing ? undefined : categories[categories.indexOf(current) + 1];
        setBallot({ ...ballot, answers: { ...ballot.answers, [step]: id }, step: next?.id || "review" });
        window.scrollTo(0, 0);
        if (editing) review();
        else go(next ? "pick" : "review", next?.id || "review");
      }} /></>;
  }
  if (settings.is_open && screen === "review" && ballot) return <>{notice}<Review ballot={ballot} categories={categories}
    people={data.occupants} error={error} busy={busy} submit={submit} back={previous}
    edit={id => { window.scrollTo(0, 0); go(id === "profile" ? "profile" : "edit", id); }} /></>;
  const receipt = screen === "done" || screen === "duplicate";
  return <main className="entry stack" id="main">
    <small className="semester">{settings.semester_label}</small>
    {receipt ? <>
      <CircleCheck className="large-icon" />
      <h1 tabIndex={-1}>{screen === "done" ? "Votes submitted" : "A ballot from this device was already received"}</h1>
      <p>Done. You can close this tab.</p>
      {settings.allow_multiple_submissions && <button className="primary" onClick={() => {
        token.current = ""; go("entry", "", true);
      }}>Start another ballot</button>}
    </> : <>
      <h1 tabIndex={-1} className="welcome">{settings.title}</h1>
      {screen === "closed" || !settings.is_open ? <>
        <div className="row"><LockKeyhole /><strong>Voting is closed.</strong></div><button onClick={load}>Check again</button>
      </> : draft ? <div className="panel stack">
        <h2>Saved progress</h2>
        {draft.removed > 0 && <p>{draft.removed} choices are no longer eligible. Please choose again.</p>}
        <button className="primary" onClick={() => {
          setBallot(draft.ballot); setSave(true); setDraft(null);
          go(draft.ballot.step === "review" ? "review" : "pick", draft.ballot.step);
        }}>Resume · {Object.keys(draft.ballot.answers).length} of {awards(data.categories, draft.ballot.role).length} answered</button>
        <button onClick={() => { if (confirm("Discard all saved choices on this device?")) discard(); }}>Discard and start over</button>
      </div> : <>
        {screen !== "profile" && <div className="stack tight">
          <p>{settings.welcome_message}</p><p>Choose one person for each award. Review your choices before submitting.</p>
          <small>{settings.disclaimer}</small>
        </div>}
        <Profile data={data} ballot={ballot} saving={save} submit={start} retry={load}
          cancel={screen === "profile" ? () => { returnTo.current = "profile"; go("review", "review", true); } : undefined} />
      </>}
    </>}
    {notice}<footer className="entry-footer"><a href="/admin">Admin</a></footer>
  </main>;
}
