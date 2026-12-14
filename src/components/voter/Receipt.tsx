import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { ErrorBox, message, request, RequestError } from "../shared";
import { getSession, useCooldown, type Submission } from "./EmailGate";

export type Account = { email: string; signOut: () => void; signingOut: boolean; signOutError: string };

export function SignedIn({ account, busy }: { account: Account; busy?: boolean }) {
  return <>
    <div className="between signed-in">
      <small>Signed in as <strong>{account.email}</strong></small>
      <button type="button" className="plain" disabled={busy || account.signingOut} onClick={account.signOut}>
        {account.signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
    <ErrorBox>{account.signOutError}</ErrorBox>
  </>;
}

export type ReceiptData = {
  kind: "new" | "existing" | "conflict";
  id?: string;
  submittedAt?: string;
  sent?: boolean;
};

export function existingReceipt(submission: Submission | null): ReceiptData {
  return { kind: "existing", id: submission?.id, submittedAt: submission?.submitted_at,
    sent: submission ? !!submission.receipt_sent_at : undefined };
}

export function Receipt({ account, receipt, expired }: {
  account: Account; receipt: ReceiptData; expired: () => void;
}) {
  const { email, signingOut, signOut, signOutError } = account;
  const [details, setDetails] = useState(receipt);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState("");
  const cooldown = useCooldown();
  const existing = receipt.kind !== "new";

  useEffect(() => {
    if (receipt.kind !== "conflict") return;
    // A unique constraint conflict may omit the ID and timestamp.
    let active = true;
    getSession().then(session => {
      if (active && session.authenticated && session.email === email && session.submission)
        setDetails(existingReceipt(session.submission));
    }).catch(() => {
      if (active) setError("Couldn’t refresh receipt details. Reload to check them again.");
    });
    return () => { active = false; };
  }, [email, receipt.kind]);

  async function resend() {
    setBusy(true);
    setError("");
    setResent(false);
    try {
      const result = await request<{ ok: boolean; email: string }>("/api/voter/resend-receipt", "POST");
      if (!result.ok || result.email !== email) throw new Error();
      setResent(true);
    } catch (err) {
      if (err instanceof RequestError && err.status === 401) { expired(); return; }
      if (err instanceof RequestError && err.details?.retry_after_seconds)
        cooldown.start(err.details.retry_after_seconds);
      setError(message(err));
    } finally { setBusy(false); }
  }

  return <>
    <CircleCheck className="large-icon" aria-hidden />
    <h1 tabIndex={-1}>{existing ? "Ballot already submitted" : "Votes submitted"}</h1>
    <div className="stack tight">
      <strong>{email}</strong>
      {details.submittedAt && <small>Submitted <time dateTime={details.submittedAt}>
        {new Date(details.submittedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
      </time></small>}
      {details.id && <small>Reference ID <span className="counter">{details.id.slice(0, 8).toUpperCase()}</span></small>}
    </div>
    <div className="stack tight">
      <p role="status">{resent ? `Receipt resent to ${email}.` : details.sent
        ? existing ? `Receipt sent to ${email}` : `A receipt with your selections has been sent to ${email}.`
        : details.sent === false ? "Your votes are saved, but the receipt email couldn't be delivered yet."
        : "Your votes are saved."}</p>
      <ErrorBox>{error}</ErrorBox>
      {(existing || (!details.sent && !resent)) && <button disabled={busy || signingOut || cooldown.seconds > 0}
        onClick={resend}>{busy ? "Sending…" : "Resend receipt email"}{cooldown.seconds > 0 && ` (${cooldown.seconds}s)`}</button>}
      <ErrorBox>{signOutError}</ErrorBox>
      <button className="plain" disabled={busy || signingOut} onClick={signOut}>
        {signingOut ? "Signing out…" : existing ? "Sign out / Switch email" : "Sign out"}
      </button>
    </div>
  </>;
}
