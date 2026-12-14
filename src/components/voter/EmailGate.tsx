"use client";

import { useEffect, useRef, useState } from "react";
import type { SurveySettings } from "@/lib/types";
import { ErrorBox, message, request, RequestError } from "../shared";

export type Submission = { id: string; submitted_at: string; receipt_sent_at: string | null };
export type Voter = { email: string; already_voted: boolean; submission: Submission | null };
export type VoterSession = ({ authenticated: true } & Voter) | { authenticated: false };
export const getSession = () => request<VoterSession>("/api/voter/session");

export function useCooldown() {
  const [seconds, setSeconds] = useState(0);
  const deadline = useRef(0);
  const running = seconds > 0;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  function start(duration: number) {
    deadline.current = Date.now() + duration * 1000;
    setSeconds(duration);
  }
  return { seconds, start };
}

export function EmailGate({ settings, verified, closed }: {
  settings: SurveySettings; verified: (voter: Voter) => void; closed: () => void;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);
  const cooldown = useCooldown();
  const field = useRef<HTMLInputElement>(null);

  async function run(action: "send" | "verify") {
    if (pending || (action === "send" && cooldown.seconds)) return;
    setError("");
    setResent(false);
    if (!sent && !field.current?.validity.valid) {
      setError("Enter a valid email address.");
      field.current?.focus();
      return;
    }
    if (action === "verify" && !/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit verification code.");
      field.current?.focus();
      return;
    }
    setPending(action);
    try {
      if (action === "send") {
        const result = await request<{ ok: boolean; email: string; cooldown_seconds: number }>(
          "/api/voter/request-code", "POST", { email: email.trim() });
        if (!result.ok || !result.email) throw new Error();
        setEmail(result.email);
        setCode("");
        setResent(sent);
        setSent(true);
        cooldown.start(result.cooldown_seconds);
      } else {
        const result = await request<Voter & { ok: boolean }>("/api/voter/verify-code", "POST", { email, code });
        if (!result.ok || !result.email || typeof result.already_voted !== "boolean") throw new Error();
        verified(result);
      }
    } catch (err) {
      if (err instanceof RequestError && err.status === 403) { closed(); return; }
      if (err instanceof RequestError && err.details?.retry_after_seconds) {
        // A previous request may have succeeded before the page was reloaded.
        setSent(true);
        cooldown.start(err.details.retry_after_seconds);
      }
      setError(message(err));
    } finally {
      setPending(null);
      requestAnimationFrame(() => field.current?.focus());
    }
  }

  return <>
    <h1 className={sent ? undefined : "welcome"} tabIndex={-1}>{sent ? "Check your email" : settings.title}</h1>
    {sent ? <p>We sent a 6-digit code to <strong>{email}</strong></p> :
      <div className="stack tight">
        <p>{settings.welcome_message}</p>
        <p>Sign in with your email to vote. One ballot per email only. We&apos;ll email your voting receipt after submission.</p>
        <small>{settings.disclaimer}</small>
      </div>}
    <form className="stack" noValidate onSubmit={event => {
      event.preventDefault();
      void run(sent ? "verify" : "send");
    }}>
      {sent ? <label key="code">Verification code
        <input ref={field} className="verification-code" required inputMode="numeric" autoComplete="one-time-code"
          maxLength={6} value={code} disabled={!!pending} aria-invalid={!!error} aria-describedby="verification-feedback"
          onChange={e => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }} />
      </label> : <label key="email">Email address
        <input ref={field} required type="email" autoComplete="email" maxLength={254} value={email}
          disabled={!!pending} aria-invalid={!!error} aria-describedby="verification-feedback"
          onChange={e => { setEmail(e.target.value); setError(""); }} />
      </label>}
      <div className="stack tight">
        <div id="verification-feedback">
          <ErrorBox>{error}</ErrorBox>
          {resent && <small role="status">A new code has been sent.</small>}
        </div>
        <button className="primary" disabled={!!pending}>{sent
          ? pending === "verify" ? "Verifying…" : "Verify & continue"
          : pending === "send" ? "Sending…" : "Send verification code"}</button>
        {sent && <>
          <button type="button" disabled={!!pending || cooldown.seconds > 0} onClick={() => run("send")}>
            {pending === "send" ? "Sending…" : cooldown.seconds ? `Resend code (${cooldown.seconds}s)` : "Resend code"}
          </button>
          <button type="button" className="plain" disabled={!!pending} onClick={() => {
            setSent(false); setCode(""); setError(""); setResent(false); cooldown.start(0);
            requestAnimationFrame(() => field.current?.focus());
          }}>Use a different email</button>
        </>}
      </div>
    </form>
  </>;
}
