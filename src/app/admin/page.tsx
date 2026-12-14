"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorBox, Loading, message, request, RequestError } from "@/components/shared";
import { Results, Winners } from "@/components/admin/Results";
import { Categories } from "@/components/admin/Categories";
import { Occupants } from "@/components/admin/Occupants";
import { Settings } from "@/components/admin/Settings";
import { byOrder } from "@/lib/ballot-utils";
import type { AdminResultsPayload, Occupant } from "@/lib/types";

const tabs = { results: "Results", categories: "Categories", occupants: "Occupants & Photos", settings: "Survey Settings" };
type Tab = keyof typeof tabs;
function tabFromURL(): Tab {
  const section = new URLSearchParams(location.search).get("section") || "";
  return Object.hasOwn(tabs, section) ? section as Tab : "results";
}

function Gate({ enter, expired }: { enter: () => void; expired: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [show, setShow] = useState(false);
  const [error, setError] = useState(expired ? "Your session expired. Please sign in again." : "");
  const [busy, setBusy] = useState(false);
  return <main className="gate stack" id="main">
    <small className="semester">Happy Hour Awards</small><h1>Admin access</h1>
    <form className="stack" onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      setBusy(true);
      setError("");
      try {
        const auth = await request<{ authenticated: boolean }>("/api/admin/auth", "POST", { passcode: input.current!.value });
        if (auth.authenticated) enter();
        else setError("Passcode not recognized.");
      } catch (e) {
        setError(e instanceof RequestError && e.status === 401 ? "Passcode not recognized." : message(e));
        input.current?.focus();
      } finally { setBusy(false); }
    }}>
      <div><label htmlFor="passcode">Passcode</label>
        <div className="password"><input required ref={input} id="passcode" autoComplete="current-password"
          type={show ? "text" : "password"} aria-invalid={!!error} />
          <button className="plain" type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button></div>
      </div>
      <ErrorBox>{error}</ErrorBox>
      <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
    <a href="/">Back to voting</a>
  </main>;
}

function Dashboard({ leave }: { leave: () => void }) {
  const [tab, setTab] = useState(tabFromURL);
  const [missing, setMissing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [snapshot, setSnapshot] = useState<{ data: AdminResultsPayload; people?: Occupant[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = useRef(false);
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++version.current;
    setBusy(true);
    try {
      const [data, roster] = await Promise.all([request<AdminResultsPayload>("/api/admin/results"),
        tabFromURL() === "results" ? undefined : request<{ occupants: Occupant[] }>("/api/admin/occupants")]);
      if (id !== version.current) return;
      data.categories.sort((a, b) => byOrder(a.category, b.category));
      setSnapshot({ data, people: roster?.occupants });
      setError("");
    } catch { if (id === version.current) setError("Couldn’t refresh the workspace. Check your connection."); }
    finally { if (id === version.current) setBusy(false); }
  }, []);
  useEffect(() => {
    void refresh();
    function pop() {
      if (dirty.current && !confirm("Discard unsaved settings?")) {
        history.pushState(null, "", "?section=settings");
        return;
      }
      setTab(tabFromURL()); setPreview(false);
      void refresh();
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [refresh]);
  function navigate(next: Tab, noPhoto = false) {
    if (dirty.current && !confirm("Discard unsaved settings?")) return;
    dirty.current = false;
    history.pushState(null, "", "?section=" + next);
    setMissing(noPhoto); setTab(next); window.scrollTo(0, 0);
    void refresh();
  }
  if (snapshot && preview) return <Winners data={snapshot.data} back={() => setPreview(false)} />;
  const settings = snapshot?.data.settings;
  const workspace = snapshot && (tab === "results" || snapshot.people) && { data: snapshot.data, people: snapshot.people || [], refresh };
  return <div className="admin"><div className="shell">
    <header className="mast between wrap">
      <div><strong>{settings?.title || "Happy Hour Awards"}</strong><small>{settings?.semester_label}</small></div>
      <div className="actions">{settings && <span className="tag">{settings.is_open ? "Open" : "Closed"}</span>}
        <button className="plain" onClick={async () => {
          if (dirty.current && !confirm("Discard unsaved settings?")) return;
          try { await request("/api/admin/auth", "DELETE"); leave(); }
          catch { setError("Sign out failed. Please try again."); }
        }}>Sign out</button>
      </div>
    </header>
    <nav aria-label="Admin sections">{(Object.keys(tabs) as Tab[]).map(key =>
      <a key={key} href={"?section=" + key} aria-current={tab === key ? "page" : undefined}
        onClick={e => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); if (tab !== key) navigate(key); } }}>{tabs[key]}</a>)}</nav>
    <main id="main" className="stack">
      {error && <ErrorBox>{error} <button disabled={busy} onClick={refresh}>Retry</button></ErrorBox>}
      {!workspace ? !error && <Loading /> : <>
        {tab === "results" && <Results data={workspace.data} busy={busy} refresh={refresh} stale={!!error}
          preview={() => { setPreview(true); window.scrollTo(0, 0); }} />}
        {tab === "categories" && <Categories {...workspace} />}
        {tab === "occupants" && <Occupants {...workspace} missing={missing} />}
        {tab === "settings" && <Settings {...workspace} dirty={dirty} showMissing={() => navigate("occupants", true)} />}
      </>}
    </main>
  </div></div>;
}

export default function Admin() {
  const [auth, setAuth] = useState<"checking" | "guest" | "expired" | "admin">("checking");
  useEffect(() => {
    let alive = true;
    function expired() { setAuth("expired"); }
    window.addEventListener("session-expired", expired);
    async function recheck() {
      if (document.visibilityState !== "visible") return;
      try {
        const auth = await request<{ authenticated: boolean }>("/api/admin/auth");
        if (alive && !auth.authenticated) setAuth(current => current === "admin" ? "expired" : current);
      } catch { /* Network loss alone does not establish expiry. */ }
    }
    document.addEventListener("visibilitychange", recheck);
    request<{ authenticated: boolean }>("/api/admin/auth").then(r => {
      if (alive) setAuth(r.authenticated ? "admin" : "guest");
    }).catch(() => { if (alive) setAuth("guest"); });
    return () => {
      alive = false;
      window.removeEventListener("session-expired", expired);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, []);
  if (auth === "checking") return <main className="gate" id="main"><Loading /></main>;
  return auth === "admin" ? <Dashboard leave={() => setAuth("guest")} /> :
    <Gate enter={() => setAuth("admin")} expired={auth === "expired"} />;
}
