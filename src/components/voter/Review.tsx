import type { Category, Occupant } from "@/lib/types";
import { roles, type Ballot } from "@/lib/ballot-utils";
import { ErrorBox, Identity } from "../shared";

export function Review({ ballot, categories, people, edit, submit, busy, error, back }: {
  ballot: Ballot; categories: Category[]; people: Occupant[]; edit: (id: string) => void;
  submit: () => void; busy: boolean; error: string; back: () => void;
}) {
  const count = Object.keys(ballot.answers).length;
  return <main id="main" className="review stack">
    <button disabled={busy} className="plain start" onClick={back}>Back</button>
    <h1 tabIndex={-1}>Review &amp; Submit</h1>
    <div className="between">
      <strong>Room {ballot.room} · {roles[ballot.role]}</strong>
      <button id="edit-profile" disabled={busy} onClick={() => edit("profile")} aria-label="Change room or role">Change</button>
    </div>
    <ol className="rows">{categories.map(c => {
      const person = people.find(p => p.id === ballot.answers[c.id]);
      return <li className="review-row" key={c.id}><strong>{c.title}</strong>
        {person ? <Identity person={person} /> : <span>Choose someone</span>}
        <button id={"edit-" + c.id} disabled={busy} onClick={() => edit(c.id)} aria-label={"Change " + c.title}>Change</button>
      </li>;
    })}</ol>
    <p>Check your choices carefully. You can’t change your votes after submitting.</p>
    <footer className="bar">
      <ErrorBox>{error}</ErrorBox>
      <div className="between"><small role="status">{busy ? "Submitting votes…" : count + " of " + categories.length + " answered"}</small>
        <button className="primary" disabled={busy || !categories.length || count !== categories.length} onClick={submit}>
          {busy ? "Submitting…" : error ? "Retry submission" : "Submit votes"}</button></div>
    </footer>
  </main>;
}
