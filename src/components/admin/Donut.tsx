import { useEffect, useId, useState } from "react";
import type { CategoryResult } from "@/lib/types";
import { percent, slicesFor } from "@/lib/results-utils";

const fills = ["#111111", "#303030", "#505050", "#707070", "#909090", "#B0B0B0", "#D0D0D0", "#F0F0F0"];
function Patterns({ prefix }: { prefix: string }) {
  return <defs>{fills.map((fill, i) => {
    const token = i + 1;
    const size = token === 8 ? 8 : 6;
    const ink = token < 5 ? "#fff" : "#111";
    return <pattern key={token} id={prefix + token} width={size} height={size} patternUnits="userSpaceOnUse">
      <rect width={size} height={size} fill={fill} />
      {(token === 3 || token === 7) && <circle cx="3" cy="3" r="1" fill={ink} />}
      <g stroke={ink} strokeWidth="1">
        {token === 2 && <path d="M-1 1L1 -1M-1 7L7 -1M5 7L7 5" />}
        {token === 4 && <path d="M0 3H6" />}
        {token === 5 && <path d="M3 0V6" />}
        {token === 6 && <path d="M-1 5L1 7M-1 -1L7 7M5 -1L7 1" />}
        {token === 8 && <path d="M-1 -1L9 9M-1 9L9 -1" />}
      </g>
    </pattern>;
  })}</defs>;
}
function arc(start: number, end: number, radius: number) {
  const inner = radius * 0.62;
  const point = (r: number, t: number) =>
    [r * Math.sin(t * 2 * Math.PI), -r * Math.cos(t * 2 * Math.PI)].join(" ");
  const large = end - start > 0.5 ? 1 : 0;
  if (end - start === 1) {
    const ring = (r: number) => "M0 " + -r + "a" + r + " " + r + " 0 1 0 0 " + 2*r + "a" + r + " " + r + " 0 1 0 0 " + -2*r + "Z";
    return ring(radius) + ring(inner);
  }
  return ["M", point(radius, start), "A", radius, radius, 0, large, 1, point(radius, end),
    "L", point(inner, end), "A", inner, inner, 0, large, 0, point(inner, start), "Z"].join(" ");
}

export function Donut({ result, unit, expand }: { result: CategoryResult; unit: string; expand: () => void }) {
  const prefix = "fill" + useId().replace(/[^a-z0-9_-]/gi, "") + "-";
  const [pin, setPin] = useState("");
  const [hover, setHover] = useState("");
  useEffect(() => {
    if (!pin && !hover) return;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") { setPin(""); setHover(""); }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [pin, hover]);
  const slices = slicesFor(result.breakdown);
  const total = result.total_votes;
  const active = slices.find(s => s.key === (hover || pin));
  function toggle(s: typeof slices[number]) {
    if (s.key === pin) { setPin(""); setHover(""); }
    else { setPin(s.key); if (s.members.length > 1) expand(); }
  }
  return <div className="chart" onMouseLeave={() => setHover("")}>
    <div className="ring">
      <svg viewBox="-110 -110 220 220" aria-hidden>
        <Patterns prefix={prefix} />
        {slices.map((s, i) => {
          const start = slices.slice(0, i).reduce((n, part) => n + part.votes, 0);
          const d = arc(start / total, (start + s.votes) / total, 105);
          return <g key={s.key} onMouseEnter={() => setHover(s.key)} onClick={() => toggle(s)} fillRule="evenodd">
            <path d={d} stroke="#111" strokeWidth={s === active ? 6 : 2} />
            <path d={d} stroke="#fff" strokeWidth="1" fill={"url(#" + prefix + s.pattern + ")"} />
          </g>;
        })}
      </svg>
      <div><strong>{total}</strong><small>{unit}</small></div>
    </div>
    <div className="legend">{slices.map((s, i) => <button key={s.key}
      aria-pressed={s.key === pin} data-active={s === active}
      onMouseEnter={() => setHover(s.key)} onFocus={() => setHover(s.key)}
      onBlur={() => setHover("")} onClick={() => toggle(s)}>
      <span className="counter">{i + 1}</span>
      <svg width="18" height="18" aria-hidden><rect x=".5" y=".5" width="17" height="17" stroke="#111" fill={"url(#" + prefix + s.pattern + ")"} /></svg>
      <span>{s.name}</span><b>{s.votes} {unit}</b><span>{percent(s.votes, total)}</span>
    </button>)}</div>
    <div className="callout" role="status">{active && <>{active.name}
      {active.members.length === 1 && " · Room " + active.members[0].room_no}
      {" · "}{active.votes} of {total} {unit} ({percent(active.votes, total)})</>}</div>
  </div>;
}
