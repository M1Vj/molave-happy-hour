import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { eligible, labelsFor, matches, natural, toggleChoice, type Answer, type Ballot } from "@/lib/ballot-utils";
import type { Category, PublicSurveyData, Occupant } from "@/lib/types";
import { ErrorBox, Identity, Portrait, SearchBox } from "../shared";

export type Filter = { query: string; room: string; anchor?: string };
const clear = { query: "", room: "" };
function Choice({ person, name, rank, weighted, eager, select }: {
  person: Occupant; name: string; rank: 0 | 1 | 2; weighted: boolean; eager: boolean; select: () => void;
}) {
  const [broken, setBroken] = useState(!person.photo_url);
  const label = [person.full_name, person.nickname, "Room " + person.room_no].filter(Boolean).join(", ");
  const content = <>
    <Portrait person={person} eager={eager} onBroken={() => setBroken(true)} />
    <span className="caption">{broken ? person.full_name : name}<small>Room {person.room_no}</small>
      {rank > 0 && (weighted ? <span className={"choice-badge" + (rank === 2 ? " second" : "")}>
        {rank === 1 ? "1st · 2pt" : "2nd · 1pt"}</span> : <span className="tick"><Check aria-hidden /></span>)}</span>
  </>;
  if (weighted) return <button type="button" className="choice" id={"person-" + person.id}
    aria-pressed={rank > 0} data-rank={rank} onClick={select}
    aria-label={label + (rank === 1 ? ", 1st choice, 2 points" : rank === 2 ? ", 2nd choice, 1 point" : "")}>
    {content}
  </button>;
  return <label className="choice" id={"person-" + person.id}>
    <input type="radio" name="nominee" className="sr" value={person.id} checked={rank === 1} onChange={select} aria-label={label} />
    {content}
  </label>;
}
function Rooms({ rooms, value, change }: { rooms: string[]; value: string; change: (r: string) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = strip.current!;
    const observer = new ResizeObserver(() => setOverflow(el.scrollWidth > el.clientWidth + 1));
    observer.observe(el);
    el.querySelector<HTMLElement>("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return () => observer.disconnect();
  }, []);
  function chip(room: string) {
    return <button key={room} aria-pressed={room === value} aria-label={room ? "Room " + room : "All rooms"}
      onClick={e => { change(room); e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); }}>
      {room === value && <Check aria-hidden />}{room || "All"}</button>;
  }
  return <div role="group" aria-label="Room" className="rooms">{chip("")}
    <div ref={strip}>{[...rooms].sort(natural).map(chip)}</div>
    {overflow && <button aria-label="Scroll rooms" onClick={() => {
      const el = strip.current!;
      el.scrollLeft = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 ? 0 : el.scrollLeft + el.clientWidth - 44;
    }}><ChevronRight /></button>}
  </div>;
}

export function Picker({ data, ballot, categories, editing, back, choose, advance, initial, remember, retry }: {
  data: PublicSurveyData; ballot: Ballot; categories: Category[]; editing: boolean;
  back: () => void; choose: (answer: Answer | undefined) => void; advance: (answer: Answer) => void;
  initial?: Filter; remember: (state: Filter) => void; retry: () => void;
}) {
  const index = categories.findIndex(c => c.id === ballot.step);
  const category = categories[index];
  const [filter, setFilter] = useState(initial || clear);
  const [searchKey, resetSearch] = useState(0);
  const [staged, stage] = useState<Answer | undefined>(ballot.answers[category.id]);
  const [announcement, announce] = useState("");
  const [filtersHidden, setFiltersHidden] = useState(false);
  const shell = useRef<HTMLElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = shell.current!;
    const bar = el.querySelector<HTMLElement>(".bar")!;
    const top = el.querySelector<HTMLElement>(".progress")!;
    const filters = el.querySelector<HTMLElement>(".filters");
    const viewport = window.visualViewport;
    function measure() {
      const height = viewport?.height || innerHeight;
      const keyboard = innerHeight - height > 120;
      el.classList.toggle("unpinned", keyboard);
      el.classList.toggle("hide-sticky-bar", keyboard || bar.offsetHeight > height * .35);
      el.style.setProperty("--progress-height", top.offsetHeight + "px");
      document.documentElement.style.setProperty("--progress-inset", (top.offsetHeight + 12) + "px");
      document.documentElement.style.setProperty("--ballot-inset", (bar.offsetHeight + 12) + "px");
    }
    const resize = new ResizeObserver(measure);
    [bar, top, filters].forEach(node => { if (node) resize.observe(node); });
    viewport?.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      viewport?.removeEventListener("resize", measure);
      document.documentElement.style.removeProperty("--progress-inset");
      document.documentElement.style.removeProperty("--ballot-inset");
    };
  }, []);
  useEffect(() => {
    let lastY = window.scrollY;
    function onScroll() {
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      if (y <= 24 || filtersRef.current?.contains(document.activeElement)) {
        setFiltersHidden(false);
        lastY = y;
        return;
      }
      if (delta > 10 && y > 64) {
        setFiltersHidden(true);
        lastY = y;
      } else if (delta < -10) {
        setFiltersHidden(false);
        lastY = y;
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const roster = new Map(data.occupants.map(p => [p.id, p]));
  const pool = ballot.order.map(id => roster.get(id)!).filter(p => p && eligible(p, category.nominee_pool));
  const labels = labelsFor(pool);
  const people = pool.filter(p => matches(p, filter.query, filter.room));
  const weighted = data.settings.enable_second_choice;
  const answer = editing ? staged : ballot.answers[category.id];
  const first = pool.find(p => p.id === answer?.first);
  const second = weighted && pool.find(p => p.id === answer?.second);
  const count = Object.keys(ballot.answers).length;
  const status = (filter.room ? "Room " + filter.room + " · " : "") + people.length + " of " + pool.length;
  useEffect(() => {
    const anchor = initial?.anchor || ballot.answers[category.id]?.first;
    if (anchor) document.getElementById("person-" + anchor)?.scrollIntoView({ block: "center" });
    // Restore once, when this keyed award mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const timeout = setTimeout(() => announce(status), 250);
    return () => clearTimeout(timeout);
  }, [status]);
  function update(next: Filter) {
    setFilter(next);
    if (!next.query && filter.query) resetSearch(v => v + 1);
  }
  function savePosition() {
    const anchor = people.find(p => (document.getElementById("person-" + p.id)?.getBoundingClientRect().top ?? 0) >= 180);
    remember({ ...filter, anchor: window.scrollY > 40 ? anchor?.id : undefined });
  }
  function summary(person: Occupant, rank: 1 | 2) {
    const hidden = !people.includes(person);
    return <button className="plain summary" onClick={() => {
      if (hidden) update(clear);
      requestAnimationFrame(() => {
        const card = document.getElementById("person-" + person.id);
        card?.scrollIntoView({ block: "center" });
        (card?.querySelector("input") ?? card)?.focus({ preventScroll: true });
      });
    }}>
      {weighted && <span className={"choice-badge" + (rank === 2 ? " second" : "")}>{rank === 1 ? "1st" : "2nd"}</span>}
      <span><Identity person={person} label={labels.get(person)?.label} size={32} />
        {hidden && <u>Show selection</u>}</span>
    </button>;
  }
  return <main ref={shell} className="picker" id="main">
    <div className="progress">
      <div className="between">
        <button className="plain" onClick={() => { savePosition(); back(); }}><ChevronLeft />{editing ? "Cancel" : "Back"}</button>
        <span className="counter">Award {index + 1} of {categories.length} · {count} answered</span>
      </div>
      <div role="progressbar" aria-label="Awards answered" aria-valuenow={count} aria-valuemax={categories.length}>
        <div style={{ width: 100 * count / categories.length + "%" }} />
      </div>
      <div className="question">
        <h1 tabIndex={-1}>{category.title}</h1>
        {category.description && <p>{category.description}</p>}
        {weighted && <small className="rule-line">1st choice = 2 pts · 2nd choice = 1 pt (optional)</small>}
      </div>
    </div>
    {pool.length ? <>
      <div ref={filtersRef} className={"filters" + (filtersHidden ? " hidden" : "")}
        onFocusCapture={() => setFiltersHidden(false)}>
        <SearchBox key={searchKey} value={filter.query} change={query => {
          setFilter({ ...filter, query });
        }} />
        <Rooms rooms={data.settings.rooms} value={filter.room} change={room => update({ ...filter, room })} />
      </div>
      <div className="between" id="match-count"><small>{status}</small><span className="sr" role="status">{announcement}</span>
        <button className="plain" disabled={!filter.room && !filter.query} onClick={() => update(clear)}>Clear filters</button>
      </div>
      {!people.length && <p>No matches{filter.room && " in Room " + filter.room}. Try a different name or clear filters.</p>}
      <fieldset className="grid"><legend className="sr">Choose {weighted ? "up to two people" : "one person"} for {category.title}</legend>
        {people.map((person, i) => <Choice key={person.id} person={person} eager={i < 6}
          name={labels.get(person)!.label} weighted={weighted} rank={person === first ? 1 : person === second ? 2 : 0}
          select={() => {
            const next = weighted ? toggleChoice(answer, person.id) : { first: person.id };
            if (editing) stage(next);
            else choose(next);
          }} />)}
      </fieldset>
    </> : <ErrorBox>This award has no eligible nominees. Please contact the organizer. <button onClick={retry}>Retry</button></ErrorBox>}
    <footer className="bar"><div className="between">
      <div className="selections" aria-live="polite" aria-atomic="true">
        {first ? summary(first, 1) : <small>{weighted ? "Choose your 1st choice" : "Choose one person"}</small>}
        {weighted && (second ? summary(second, 2) : <small>2nd choice optional</small>)}
      </div>
      <button className="primary" disabled={!first} onClick={() => { if (answer) { savePosition(); advance(answer); } }}>
        {editing ? "Save change" : index + 1 === categories.length ? "Review answers" : "Next"}</button>
    </div></footer>
  </main>;
}
