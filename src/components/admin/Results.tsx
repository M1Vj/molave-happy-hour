import { useRef, useState } from "react";
import { Download, Printer, RefreshCw } from "lucide-react";
import { natural, voters } from "@/lib/ballot-utils";
import { consistent, percent, resultsCSV, scoring, timestamp } from "@/lib/results-utils";
import type { AdminResultsPayload, CategoryResult, NomineeTally, ScoringMode } from "@/lib/types";
import { ErrorBox, Identity } from "../shared";
import { Donut } from "./Donut";

export function Export({ data }: { data: AdminResultsPayload }) {
  const [error, setError] = useState("");
  return <><button type="button" onClick={() => {
    try {
      const file = new Blob(["\uFEFF", resultsCSV(data)], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = "awards-" + data.generated_at.replaceAll(":", "-") + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setError("");
    } catch { setError("Couldn’t export results. Allow downloads and try again."); }
  }}><Download />Export CSV</button><ErrorBox>{error}</ErrorBox></>;
}

function Participation({ data }: { data: AdminResultsPayload }) {
  const { summary, participation_by_role, participation_by_room } = data;
  const rows = [...participation_by_room].sort((a, b) => natural(a.room_no, b.room_no));
  const max = Math.max(1, ...rows.map(r => r.submissions));
  return <section className="panel stack">
    <dl className="kpis">
      <div><dt>Responses</dt><dd>{summary.total_submissions}</dd></div>
      <div><dt>Rooms reporting</dt><dd>{summary.rooms_reporting} / {summary.total_rooms}</dd></div>
      <div><dt>Voter roles</dt><dd className="split">{participation_by_role.map(r =>
        <span key={r.role}>{r.submissions} <small>{r.label}</small></span>)}</dd></div>
    </dl>
    <table className="bars">
      <caption>Responses by room</caption>
      <thead className="sr"><tr><th>Room</th><th colSpan={2}>Responses</th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.room_no}><th scope="row">Room {r.room_no}</th>
        <td aria-hidden><div style={{ width: r.submissions * 100 / max + "%" }} /></td><td>{r.submissions}</td></tr>)}</tbody>
    </table>
  </section>;
}
function Breakdown({ person }: { person: NomineeTally }) {
  return <small>{person.first_choice_votes}×1st · {person.second_choice_votes}×2nd</small>;
}
function AwardPanel({ result, number, mode }: { result: CategoryResult; number: number; mode: ScoringMode }) {
  const { weighted, unit } = scoring(mode);
  const { category: c, total_votes: total, all_nominees: rows } = result;
  const details = useRef<HTMLDetailsElement>(null);
  return <section className="panel stack award">
    <header className="row">
      <span className="counter">{String(number).padStart(2, "0")}</span>
      <div><h2 tabIndex={-1} id={"award-" + c.id}>{c.title}</h2>
        {c.description && <p>{c.description}</p>}
        <small>{c.voter_eligibility === "all" ? "All voters" : voters[c.voter_eligibility] + " voters"} · {total} {unit}</small>
      </div>{!c.is_active && <span className="tag">Inactive</span>}
    </header>
    {!consistent(result) && <ErrorBox>These counts need review. The certificate has been withheld.</ErrorBox>}
    {total ? <div className="award-body">
      <div><h3>Top 3 Leaderboard</h3>
        <ol className="rows">{result.top_three.map(p => <li key={p.occupant_id} className="leader">
          <span className={"rank counter rank-" + p.rank}>{p.rank}</span>
          <div><Identity person={p} size={44} />
            {weighted && <Breakdown person={p} />}</div>
          {p.tied && <small className="tag">Tied</small>}
          <span className="numbers"><b>{p.votes} {unit}</b><small>{percent(p.votes, total)}</small></span>
        </li>)}</ol>
      </div>
      <Donut result={result} unit={unit} expand={() => { details.current!.open = true; }} />
    </div> : <p>No {unit} yet</p>}
    <details ref={details}>
      <summary>All nominees ({rows.length})</summary>
      <table className="nominees"><caption className="sr">{c.title} · All nominees</caption>
        <thead><tr><th>Rank</th><th>Name<span className="mobile"> / Room</span></th><th className="wide">Room</th>
          {weighted && <><th>1st</th><th>2nd</th></>}
          <th>{weighted ? "Points" : "Votes"}<span className="mobile"> / %</span></th><th className="wide">%</th></tr></thead>
        <tbody>{rows.map(p => <tr key={p.occupant_id}>
          <td>{p.rank ?? "—"} {p.tied && "Tied"}</td><th scope="row">{p.full_name}{p.nickname && " (" + p.nickname + ")"}
            <small className="mobile">Room {p.room_no}</small></th><td className="wide">{p.room_no}</td>
          {weighted && <><td>{p.first_choice_votes}</td><td>{p.second_choice_votes}</td></>}
          <td>{p.votes}<small className="mobile">{percent(p.votes, total)}</small></td><td className="wide">{percent(p.votes, total)}</td>
        </tr>)}</tbody>
      </table>
    </details>
    <a className="start" href="#jump">Back to awards</a>
  </section>;
}

export function Winners({ data, back }: { data: AdminResultsPayload; back: () => void }) {
  const { weighted, unit, label } = scoring(data.scoring_mode);
  return <main className="sheet stack" id="main">
    <div className="between"><button onClick={back}>Back to results</button>
      <button className="primary" onClick={() => window.print()}><Printer />Print</button></div>
    <table><thead><tr><th colSpan={2}>
      <h1>{data.settings.title}</h1>
      <h2>Winners sheet {data.settings.is_open && "· Provisional"}</h2>
      <p>{label}</p>
      <p>{data.settings.semester_label} · {timestamp(data.generated_at)}</p>
    </th></tr><tr><th>Award</th><th>Winner</th></tr></thead>
      <tbody>{data.categories.filter(r => r.category.is_active).map(r => {
        const winners = r.all_nominees.filter(p => p.rank === 1);
        return <tr key={r.category.id}><th scope="row">{r.category.title}</th>
          <td>{!consistent(r) ? "Withheld pending review" : !winners.length ? "No winner yet" :
            winners.map(p => <div key={p.occupant_id}><strong>{p.full_name}</strong> · Room {p.room_no} · {p.votes} {unit}{p.tied && " · Tied"}
              {weighted && <Breakdown person={p} />}</div>)}</td>
        </tr>;
      })}</tbody>
    </table>
  </main>;
}

export function Results({ data, refresh, busy, preview, stale }: {
  data: AdminResultsPayload; refresh: () => void; busy: boolean; preview: () => void; stale: boolean;
}) {
  const [jump, setJump] = useState("");
  const target = data.categories.some(r => r.category.id === jump) ? jump : data.categories[0]?.category.id;
  return <div className="stack">
    <div className="between wrap">
      <div className="stack tight">
        <div className="row wrap"><h1>Results</h1><span className="tag">{scoring(data.scoring_mode).label}</span></div>
        <small>{stale ? "Showing results from " : "Updated "}{timestamp(data.generated_at)}</small>
      </div>
      <div className="actions">
        <button onClick={refresh} disabled={busy}><RefreshCw />{busy ? "Refreshing…" : "Refresh"}</button>
        <Export data={data} /><button className="primary" onClick={preview}>Winners Sheet</button>
      </div>
    </div>
    <Participation data={data} />
    {data.categories.length ? <form className="row jump" onSubmit={e => {
      e.preventDefault();
      const title = document.getElementById("award-" + target);
      title?.focus(); title?.scrollIntoView();
    }}>
      <label>Jump to award<select id="jump" value={target} onChange={e => setJump(e.target.value)}>
        {data.categories.map(({ category: c }) => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select></label><button>Go</button>
    </form> : <p>No categories yet. Add an award in Categories.</p>}
    {data.categories.map((result, i) => <AwardPanel key={result.category.id} result={result} number={i + 1} mode={data.scoring_mode} />)}
  </div>;
}
