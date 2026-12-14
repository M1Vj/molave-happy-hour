import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { eligible, labelsFor, matches, natural, type Ballot } from "@/lib/ballot-utils";
import type { Category, PublicSurveyData, Occupant } from "@/lib/types";
import { ErrorBox, Identity, Portrait, SearchBox } from "../shared";

export type Filter = { query: string; room: string; anchor?: string };
const clear = { query: "", room: "" };
function Choice({ person, name, checked, eager, select }: {
  person: Occupant; name: string; checked: boolean; eager: boolean; select: () => void;
}) {
  const [broken, setBroken] = useState(!person.photo_url);
  return <label className="choice" id={"person-" + person.id}>
    <input type="radio" name="nominee" className="sr" value={person.id} checked={checked} onChange={select}
      aria-label={[person.full_name, person.nickname, "Room " + person.room_no].filter(Boolean).join(", ")} />
    <Portrait person={person} eager={eager} onBroken={() => setBroken(true)} />
    <span className="caption">{broken ? person.full_name : name}<small>Room {person.room_no}</small>
      {checked && <span className="tick"><Check aria-hidden /></span>}</span>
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
  back: () => void; choose: (id: string) => void; advance: (id: string) => void;
  initial?: Filter; remember: (state: Filter) => void; retry: () => void;
}) {
  const index = categories.findIndex(c => c.id === ballot.step);
  const category = categories[index];
  const [filter, setFilter] = useState(initial || clear);
  const [searchKey, resetSearch] = useState(0);
  const [staged, stage] = useState(ballot.answers[category.id]);
  const [compact, setCompact] = useState(false);
  const [announcement, announce] = useState("");
  const title = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = shell.current!;
    const bar = el.querySelector<HTMLElement>(".bar")!;
    const top = el.querySelector<HTMLElement>(".progress")!;
    const filters = el.querySelector<HTMLElement>(".filters");
    const viewport = window.visualViewport;
    function measure() {
      const height = viewport?.height || innerHeight;
      const pinned = top.offsetHeight + (filters?.offsetHeight || 0);
      const keyboard = innerHeight - height > 120;
      const compact = keyboard || height < 600 || pinned + bar.offsetHeight > height * .4;
      el.classList.toggle("unpinned", compact);
      el.classList.toggle("hide-sticky-bar", keyboard || bar.offsetHeight > height * .35);
      el.style.setProperty("--progress-height", top.offsetHeight + "px");
      document.documentElement.style.setProperty("--ballot-inset", (bar.offsetHeight + 12) + "px");
    }
    const resize = new ResizeObserver(measure);
    [bar, top, filters].forEach(node => { if (node) resize.observe(node); });
    viewport?.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      viewport?.removeEventListener("resize", measure);
      document.documentElement.style.removeProperty("--ballot-inset");
    };
  }, []);
  const roster = new Map(data.occupants.map(p => [p.id, p]));
  const pool = ballot.order.map(id => roster.get(id)!).filter(p => p && eligible(p, category.nominee_pool));
  const labels = labelsFor(pool);
  const people = pool.filter(p => matches(p, filter.query, filter.room));
  const selected = pool.find(p => p.id === (editing ? staged : ballot.answers[category.id]));
  const count = Object.keys(ballot.answers).length;
  const status = (filter.room ? "Room " + filter.room + " · " : "") + people.length + " of " + pool.length;
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setCompact(entry.boundingClientRect.bottom <= 52),
      { rootMargin: "-52px 0px 0px" });
    observer.observe(title.current!);
    const anchor = initial?.anchor || ballot.answers[category.id];
    if (anchor) document.getElementById("person-" + anchor)?.scrollIntoView({ block: "center" });
    return () => observer.disconnect();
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
    if (compact) document.getElementById("match-count")?.scrollIntoView({ block: "start" });
  }
  function savePosition() {
    const anchor = people.find(p => (document.getElementById("person-" + p.id)?.getBoundingClientRect().top ?? 0) >= 156);
    remember({ ...filter, anchor: compact ? anchor?.id : undefined });
  }
  return <main ref={shell} className="picker" id="main">
    <div className="progress">
      <div className="between">
        <button className="plain" onClick={() => { savePosition(); back(); }}><ChevronLeft />{editing ? "Cancel" : "Back"}</button>
        {compact && <strong className="compact">{category.title}</strong>}
        <span className="counter">Award {index + 1} of {categories.length}</span>
      </div>
      <div role="progressbar" aria-label="Awards answered" aria-valuenow={count} aria-valuemax={categories.length}>
        <div style={{ width: 100 * count / categories.length + "%" }} />
      </div>
    </div>
    <div className="question" ref={title}>
      <small>{count} answered</small>
      <h1 tabIndex={-1}>{category.title}</h1>{category.description && <p>{category.description}</p>}
    </div>
    {pool.length ? <>
      <div className="filters">
        <SearchBox key={searchKey} value={filter.query} change={query => {
          setFilter({ ...filter, query });
          if (compact) document.getElementById("match-count")?.scrollIntoView({ block: "start" });
        }} />
        <Rooms rooms={data.settings.rooms} value={filter.room} change={room => update({ ...filter, room })} />
      </div>
      <div className="between" id="match-count"><small>{status}</small><span className="sr" role="status">{announcement}</span>
        <button className="plain" disabled={!filter.room && !filter.query} onClick={() => update(clear)}>Clear filters</button>
      </div>
      {!people.length && <p>No matches{filter.room && " in Room " + filter.room}. Try a different name or clear filters.</p>}
      <fieldset className="grid"><legend className="sr">Choose one person for {category.title}</legend>
        {people.map((person, i) => <Choice key={person.id} person={person} eager={i < 6}
          name={labels.get(person)!.label} checked={person === selected}
          select={() => editing ? stage(person.id) : choose(person.id)} />)}
      </fieldset>
    </> : <ErrorBox>This award has no eligible nominees. Please contact the organizer. <button onClick={retry}>Retry</button></ErrorBox>}
    <footer className="bar"><div className="between">
      {selected ? <button className="plain summary" onClick={() => {
        update(clear);
        requestAnimationFrame(() => {
          const card = document.getElementById("person-" + selected.id);
          card?.scrollIntoView({ block: "center" });
          card?.querySelector("input")?.focus({ preventScroll: true });
        });
      }}><span><Identity person={selected} label={labels.get(selected)?.label} size={32} />
        {!people.includes(selected) && <u>Show selection</u>}</span></button> : <small>Choose one person</small>}
      <button className="primary" disabled={!selected} onClick={() => { savePosition(); advance(selected!.id); }}>
        {editing ? "Save change" : index + 1 === categories.length ? "Review answers" : "Next"}</button>
    </div></footer>
  </main>;
}
