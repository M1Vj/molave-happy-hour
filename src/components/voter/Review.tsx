import type { Category, Occupant } from "@/lib/types";
import { roles, type Ballot } from "@/lib/ballot-utils";
import { ErrorBox, Identity } from "../shared";
import { SignedIn, type Account } from "./Receipt";

export function Review({ account, ballot, categories, people, weighted, edit, submit, busy, error, back }: {
  account: Account; weighted: boolean;
  ballot: Ballot; categories: Category[]; people: Occupant[]; edit: (id: string) => void;
  submit: () => void; busy: boolean; error: string; back: () => void;
}) {
  const count = Object.keys(ballot.answers).length;
  const submitting = busy && !account.signingOut;
  return <main id="main" className="review stack">
    <button disabled={busy} className="plain start" onClick={back}>Back</button>
    <h1 tabIndex={-1}>Review &amp; Submit</h1>
    <SignedIn account={account} busy={busy} />
    <div className="between">
      <strong>Room {ballot.room} · {roles[ballot.role]}</strong>
      <button id="edit-profile" disabled={busy} onClick={() => edit("profile")} aria-label="Change room or role">Change</button>
    </div>
    <ol className="rows">{categories.map(c => {
      const answer = ballot.answers[c.id];
      const first = people.find(p => p.id === answer?.first);
      const second = weighted && people.find(p => p.id === answer?.second);
      return <li className="review-row" key={c.id}><strong>{c.title}</strong>
        <div className="stack tight">
          {first ? <div className="review-choice">
            {weighted && <span className="choice-badge">1st · 2pt</span>}<Identity person={first} />
          </div> : <span>Choose someone</span>}
          {second && <div className="review-choice">
            <span className="choice-badge second">2nd · 1pt</span><Identity person={second} />
          </div>}
        </div>
        <button id={"edit-" + c.id} disabled={busy} onClick={() => edit(c.id)} aria-label={"Change " + c.title}>Change</button>
      </li>;
    })}</ol>
    <p>Check your choices carefully. You can’t change your votes after submitting.</p>
    <footer className="bar">
      <ErrorBox>{error}</ErrorBox>
      <div className="between"><small role="status">{submitting ? "Submitting votes…" : count + " of " + categories.length + " answered"}</small>
        <button className="primary" disabled={busy || !categories.length || count !== categories.length} onClick={submit}>
          {submitting ? "Submitting…" : error ? "Retry submission" : "Submit votes"}</button></div>
    </footer>
  </main>;
}
