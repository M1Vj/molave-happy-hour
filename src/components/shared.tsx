import Image from "next/image";
import { CircleAlert, Search, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { Occupant } from "@/lib/types";

export type Person = Pick<Occupant, "full_name" | "nickname" | "room_no" | "photo_url">;

export function Portrait({ person, size, eager, onBroken }: {
  person: Person; size?: number; eager?: boolean; onBroken?: () => void;
}) {
  const [broken, setBroken] = useState("");
  const url = person.photo_url;
  const words = person.full_name.trim().split(/\s+/);
  const initials = ((words[0][0] || "?") + (words.length > 1 ? words.at(-1)![0] : "")).toUpperCase();
  return <span className={"portrait" + (size ? " thumb" : "")} style={{ width: size }} aria-hidden>
    {url && url !== broken && /^https:\/\/([\w-]+\.supabase\.co|api\.dicebear\.com)\//i.test(url) ?
      <Image src={url} alt="" width={384} height={384} loading={eager ? "eager" : "lazy"}
        sizes={size ? size + "px" : "(min-width:900px) 167px, (min-width:600px) 23vw, 31vw"}
        onError={() => { setBroken(url); onBroken?.(); }} /> : initials}
  </span>;
}
export function Identity({ person, size = 40, label }: { person: Person; size?: number; label?: string }) {
  return <span className="identity"><Portrait person={person} size={size} />
    <span><strong>{label || person.full_name}</strong><small>Room {person.room_no}</small></span>
  </span>;
}
export function SearchBox({ value, change }: { value: string; change: (s: string) => void }) {
  const field = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  return <div className="search">
    <Search aria-hidden /><input type="search" ref={field} defaultValue={value}
      aria-label="Search by name or nickname" placeholder="Search by name or nickname"
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={e => { composing.current = false; change(e.currentTarget.value); }}
      onChange={e => { if (!composing.current) change(e.target.value); }} />
    {value && <button type="button" className="plain" aria-label="Clear search"
      onClick={() => { field.current!.value = ""; change(""); field.current?.focus(); }}><X /></button>}
  </div>;
}
export function ErrorBox({ children }: { children: ReactNode }) {
  return children ? <div className="error" role="alert"><CircleAlert aria-hidden /><div>{children}</div></div> : null;
}
export function Loading() {
  return <div className="stack skeleton" role="status"><span className="sr">Loading…</span>
    <div /><div /><div /><div /></div>;
}
export class RequestError extends Error {
  constructor(public status: number, message: string, public hasVotes = false,
    public details?: { retry_after_seconds?: number; submission_id?: string; submitted_at?: string }) { super(message); }
}
export async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, { method, cache: "no-store",
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  const result = await response.json().catch(() => null);
  if (response.status === 401 && url.startsWith("/api/admin/") && url !== "/api/admin/auth")
    window.dispatchEvent(new Event("session-expired"));
  if (!response.ok || !result) throw new RequestError(response.status, result?.error || "Check your connection and try again.", result?.has_votes, result);
  return result;
}
export function message(e: unknown) {
  return e instanceof RequestError ? e.message : "Check your connection and try again.";
}
