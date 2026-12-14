"use client";

import { useEffect, useRef, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Loading, request, RequestError } from "@/components/shared";
import { EmailGate, getSession, type Voter } from "@/components/voter/EmailGate";
import { existingReceipt, Receipt, SignedIn, type ReceiptData } from "@/components/voter/Receipt";
import { Profile } from "@/components/voter/Profile";
import { Picker, type Filter } from "@/components/voter/Picker";
import { Review } from "@/components/voter/Review";
import { awards, decodeDraft, encodeDraft, reconcile, voteFor, type Ballot, type Profile as Details } from "@/lib/ballot-utils";
import type { PublicSurveyData } from "@/lib/types";

const draftKey = (email: string) => "molave.ballot.v2." + email;
const storageWarning = "Progress is only available in this tab.";
const getSurvey = () => request<PublicSurveyData>("/api/survey");
type Screen = "login" | "entry" | "profile" | "review" | "receipt" | "closed" | "edit" | "pick";
type Route = { screen: Screen; step: string };
type VoteResponse = {
  ok: boolean; submission_id: string; submitted_at: string; voter_email: string; receipt_sent: boolean;
  votes_recorded?: number;
};

export default function Voting() {
  const [data, setData] = useState<PublicSurveyData>();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [route, setRoute] = useState<Route>({ screen: "login", step: "" });
  const [email, setEmail] = useState("");
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [draft, setDraft] = useState<ReturnType<typeof decodeDraft>>(null);
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [save, setSave] = useState(false);
  const [warning, warn] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const lastAdvance = useRef(0);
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
  function discard(owner = email) {
    if (!owner) return;
    try { localStorage.removeItem(draftKey(owner)); }
    catch { warn("Couldn’t remove saved progress. Clear this site’s data on shared devices."); }
    setDraft(null);
  }
  function resetFlow() {
    session.current = crypto.randomUUID();
    filters.current = {};
    returnTo.current = "";
    lastAdvance.current = 0;
    setSignOutError("");
    setReceipt(null);
    setDraft(null);
    setBallot(null);
    setSave(false);
    warn("");
  }
  function login(reason = "") {
    resetFlow();
    setEmail("");
    warn(reason);
    go("login", "", true);
  }
  function expire() {
    // Retain the owner with the in-memory ballot, but invalidate all prior history entries.
    session.current = crypto.randomUUID();
    setReceipt(null);
    warn("Your session expired. Verify your email again to continue.");
    go("login", "", true);
  }
  function finish(owner: string, result: ReceiptData) {
    resetFlow();
    setEmail(owner);
    discard(owner);
    setReceipt(result);
    go("receipt", "", true);
  }
  function enter(fresh: PublicSurveyData, voter: Voter) {
    if (voter.already_voted) {
      finish(voter.email, existingReceipt(voter.submission));
      return;
    }
    if (email === voter.email && settings?.run_id === fresh.settings.run_id && ballot) {
      const next = reconcile(fresh, ballot);
      setBallot(next);
      warn("");
      go(!fresh.settings.rooms.includes(next.room) ? "entry" : next.step === "review" ? "review" : "pick", next.step, true);
      return;
    }
    resetFlow();
    setEmail(voter.email);
    try {
      const raw = localStorage.getItem(draftKey(voter.email));
      const saved = raw ? decodeDraft(fresh, raw) : null;
      setDraft(saved);
      if (raw && !saved) discard(voter.email);
    } catch { warn(storageWarning); }
    go("entry", "", true);
  }
  function closeVoting() {
    session.current = crypto.randomUUID();
    setData(current => current && { ...current, settings: { ...current.settings, is_open: false } });
    go("closed", "", true);
  }
  async function signOut() {
    if (locked.current) return;
    locked.current = true;
    setSigningOut(true);
    setSignOutError("");
    try {
      const result = await request<{ authenticated: boolean }>("/api/voter/session", "DELETE");
      if (result.authenticated !== false) throw new Error();
      login();
    } catch { setSignOutError("Couldn’t sign out. Check your connection and try again."); }
    finally { setSigningOut(false); locked.current = false; }
  }
  async function load() {
    setLoadFailed(false);
    setLoading(true);
    try {
      const [fresh, voter] = await Promise.all([getSurvey(), getSession().catch(() => null)]);
      setData(fresh);
      if (settings && settings.run_id !== fresh.settings.run_id) {
        discard();
        resetFlow();
        setEmail("");
      }
      if (!fresh.settings.is_open) {
        session.current = crypto.randomUUID();
        go("closed", "", true);
      } else if (!voter) setLoadFailed(true);
      else if (!voter.authenticated) {
        if (ballot && settings?.run_id === fresh.settings.run_id) expire();
        else login();
      } else if (voter.email && typeof voter.already_voted === "boolean") enter(fresh, voter);
      else setLoadFailed(true);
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
    if (!email || !data || !ballot || !save || !data.settings.is_open || screen === "login") return;
    try {
      localStorage.setItem(draftKey(email), encodeDraft(data, { ...ballot, step: screen === "pick" ? step : ballot.step }));
    } catch { warn(storageWarning); }
  }, [ballot, data, email, save, screen, step]);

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
  async function submit() {
    if (!email || !ballot || locked.current || !settings) return;
    locked.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      const [fresh, voter] = await Promise.all([getSurvey(), getSession()]);
      setData(fresh);
      if (fresh.settings.run_id !== settings.run_id) {
        discard();
        login("A new survey has started. Verify your email to start a new ballot.");
        if (!fresh.settings.is_open) closeVoting();
        return;
      }
      if (!fresh.settings.is_open) { closeVoting(); return; }
      if (!voter.authenticated || voter.email !== email) { expire(); return; }
      if (typeof voter.already_voted !== "boolean") throw new Error();
      if (voter.already_voted) { finish(email, existingReceipt(voter.submission)); return; }
      const next = reconcile(fresh, { ...ballot, step: "review" });
      setBallot(next);
      const current = awards(fresh.categories, next.role);
      if (!fresh.settings.rooms.includes(next.room)) { go("entry", "", true); warn("Choose a current room."); return; }
      if (fresh.settings.enable_second_choice !== settings.enable_second_choice) {
        setError("The voting rules changed. Review your choices again before submitting."); return;
      }
      if (!current.length || current.some(c => !next.answers[c.id] || next.answers[c.id].second !== ballot.answers[c.id]?.second ||
          !categories.some(old => old.id === c.id && old.title === c.title)) ||
          current.length !== categories.length) {
        setError("The ballot changed. Check your answers again before submitting."); return;
      }
      const votes = current.map(c => voteFor(c.id, next.answers[c.id], fresh.settings.enable_second_choice));
      sent = true;
      const result = await request<VoteResponse>("/api/vote", "POST", { voter_role: next.role, room_no: next.room, votes });
      if (!result.ok || !result.submission_id || result.voter_email !== email ||
          (result.votes_recorded !== undefined && result.votes_recorded !== votes.length)) throw new Error();
      finish(result.voter_email, { kind: "new", id: result.submission_id, submittedAt: result.submitted_at,
        sent: result.receipt_sent });
    } catch (e) {
      if (e instanceof RequestError && e.status === 401) expire();
      else if (e instanceof RequestError && e.status === 409) finish(email, {
        kind: "conflict", id: e.details?.submission_id, submittedAt: e.details?.submitted_at,
      });
      else if (e instanceof RequestError && e.status === 403) closeVoting();
      else if (e instanceof RequestError && e.status === 400) setError(e.message);
      else setError(sent ? "We couldn’t confirm your submission. Check your connection before retrying." : "We couldn’t check the ballot. Try again.");
    } finally { setBusy(false); locked.current = false; }
  }

  if (loading) return <main id="main" className="entry"><Loading /></main>;
  if (loadFailed || !data || !settings) return <main id="main" className="entry stack"><h1>We couldn’t load the ballot</h1><button onClick={load}>Retry</button></main>;
  const notice = warning && <div role="status" className="notice">{warning}</div>;
  const account = { email, signingOut, signOut, signOutError };
  const current = categories.find(c => c.id === step);
  if (settings.is_open && email && ballot && current && (screen === "pick" || screen === "edit")) {
    const editing = screen === "edit";
    function review() {
      returnTo.current = step;
      if (history.state?.molave?.parent?.screen === "review") history.back();
      else go("review", "review", true);
    }
    return <>{notice}<Picker key={step} ballot={{ ...ballot, step }} data={data} categories={categories} editing={editing}
      retry={load} back={editing ? review : previous} initial={editing ? undefined : filters.current[step]}
      remember={state => { if (!editing) filters.current[step] = state; }}
      choose={answer => {
        lastAdvance.current = 0;
        const answers = { ...ballot.answers };
        if (answer) answers[step] = answer;
        else delete answers[step];
        setBallot({ ...ballot, step, answers });
      }}
      advance={answer => {
        if (!editing && Date.now() - lastAdvance.current < 350) return;
        lastAdvance.current = editing ? 0 : Date.now();
        const next = editing ? undefined : categories[categories.indexOf(current) + 1];
        setBallot({ ...ballot, answers: { ...ballot.answers, [step]: answer }, step: next?.id || "review" });
        window.scrollTo(0, 0);
        if (editing) review();
        else go(next ? "pick" : "review", next?.id || "review");
      }} /></>;
  }
  if (settings.is_open && email && screen === "review" && ballot) return <>{notice}<Review account={account} ballot={ballot} categories={categories}
    people={data.occupants} weighted={settings.enable_second_choice} error={error} busy={busy || signingOut} submit={submit} back={previous}
    edit={id => { window.scrollTo(0, 0); go(id === "profile" ? "profile" : "edit", id); }} /></>;
  return <main className="entry stack" id="main">
    <small className="semester">{settings.semester_label}</small>
    {screen === "closed" || !settings.is_open ? <>
      <h1 tabIndex={-1} className="welcome">{settings.title}</h1>
      <div className="row"><LockKeyhole /><strong>Voting is closed.</strong></div><button onClick={load}>Check again</button>
    </> : screen === "login" || !email ? <>
      {notice}
      <EmailGate settings={settings} verified={voter => enter(data, voter)} closed={closeVoting} />
    </> : receipt ? <>
      <Receipt account={account} receipt={receipt} expired={expire} />
      {notice}
    </> : <>
      <h1 tabIndex={-1} className="welcome">{settings.title}</h1>
      {screen !== "profile" && !draft && <p>{settings.enable_second_choice
        ? "Choose one or two people for each award." : "Choose one person for each award."} Review your choices before submitting.</p>}
      <SignedIn account={account} />
      {notice}
      {draft ? <div className="panel stack" inert={signingOut}>
        <h2>Saved progress</h2>
        {draft.removed > 0 && <p>{draft.removed} choices are no longer eligible. Please choose again.</p>}
        {draft.removedSeconds > 0 && <p>Some saved second choices no longer apply and were removed.</p>}
        <button className="primary" onClick={() => {
          setBallot(draft.ballot); setSave(true); setDraft(null);
          go(draft.ballot.step === "review" ? "review" : "pick", draft.ballot.step);
        }}>Resume · {Object.keys(draft.ballot.answers).length} of {awards(data.categories, draft.ballot.role).length} answered</button>
        <button onClick={() => { if (confirm("Discard all saved choices on this device?")) discard(); }}>Discard and start over</button>
      </div> :
        <Profile data={data} ballot={ballot} saving={save} submit={start} retry={load} signingOut={signingOut}
          cancel={screen === "profile" ? () => { returnTo.current = "profile"; go("review", "review", true); } : undefined} />
      }
    </>}
    <footer className="entry-footer"><a href="/admin">Admin</a></footer>
  </main>;
}
