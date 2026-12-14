import type { Category, Occupant, OccupantRole, PublicSurveyData } from "./types";

export const roles = { freshman: "Freshman", bigbrod: "Bigbrod" };
export const voters = { all: "Everyone", freshman: "Freshman", non_freshman: "Bigbrod" };
export const pools = { all: "Everyone", ...roles };
export const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "")
  .toLowerCase().trim().replace(/\s+/g, " ");
export const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
export const byOrder = (a: Category, b: Category) => a.sort_order - b.sort_order || a.id.localeCompare(b.id);
export function awards(categories: Category[], role: string) {
  if (role !== "freshman" && role !== "bigbrod") return [];
  return categories.filter(c => c.is_active && (c.voter_eligibility === "all" ||
    c.voter_eligibility === (role === "bigbrod" ? "non_freshman" : "freshman"))).sort(byOrder);
}
export function eligible(person: Occupant, pool: Category["nominee_pool"]) {
  return person.is_active && (person.role === "freshman" || person.role === "bigbrod") &&
    (pool === "all" || person.role === pool);
}
type Identity = Pick<Occupant, "nickname" | "room_no" | "full_name">;
export function matches(person: Identity, query: string, room: string) {
  const name = normalize(person.full_name + " " + (person.nickname || ""));
  return (!room || person.room_no === room) && normalize(query).split(" ").every(word => name.includes(word));
}
export function labelsFor<T extends Identity>(people: T[]) {
  const labels = people.map(p => p.nickname || p.full_name);
  const duplicates = (names: string[], i: number) =>
    names.some((n, j) => i !== j && normalize(n) === normalize(names[i]));
  const full = people.map((p, i) => p.nickname && duplicates(labels, i)
    ? p.nickname + " · " + p.full_name : labels[i]);
  const identities = full.map((label, i) => label + " " + people[i].room_no);
  return new Map(people.map((p, i) => [p, {
    label: full[i], ambiguous: duplicates(identities, i),
  }]));
}

export type Profile = { room: string; role: OccupantRole };
export type Answer = { first: string; second?: string | null };
export type Ballot = Profile & { order: string[]; answers: Record<string, Answer>; step: string };

export function toggleChoice(answer: Answer | undefined, id: string): Answer | undefined {
  if (!answer) return { first: id };
  if (answer.first === id) return answer.second ? { first: answer.second } : undefined;
  if (answer.second === id) return { first: answer.first };
  return { first: answer.first, second: id };
}

export function voteFor(category_id: string, answer: Answer, weighted: boolean) {
  return { category_id, occupant_id: answer.first, second_occupant_id: weighted ? answer.second ?? null : null };
}
export function shuffled(ids: string[]) {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function reconcile(data: PublicSurveyData, ballot: Ballot): Ballot {
  const ids = new Set(data.occupants.filter(p => p.is_active).map(p => p.id));
  const order = ballot.order.filter(id => ids.delete(id)).concat(shuffled([...ids]));
  const categories = awards(data.categories, ballot.role);
  const answers: Ballot["answers"] = {};
  for (const c of categories) {
    const answer = ballot.answers[c.id];
    if (!answer) continue;
    const { first, second } = answer;
    const valid = (id: string) => data.occupants.some(p => p.id === id && eligible(p, c.nominee_pool));
    if (!valid(first)) continue;
    answers[c.id] = data.settings.enable_second_choice && second && second !== first && valid(second)
      ? { first, second } : { first };
  }
  const missing = categories.find(c => !answers[c.id]);
  const step = categories.some(c => c.id === ballot.step) ? ballot.step : missing?.id || "review";
  return { ...ballot, order, answers, step };
}

const day = 86400000;
export function encodeDraft(data: PublicSurveyData, ballot: Ballot) {
  const { room, role, answers, step, order } = ballot;
  return JSON.stringify({ version: 2, run: data.settings.run_id, revision: data.settings.updated_at,
    expires: Date.now() + day, room, role, answers, step, order });
}
export function decodeDraft(data: PublicSurveyData, raw: string) {
  try {
    const d = JSON.parse(raw);
    if (![1, 2].includes(d.version) || d.run !== data.settings.run_id || !Number.isFinite(d.expires) ||
        d.expires <= Date.now() || d.expires > Date.now() + day || !data.settings.rooms.includes(d.room) ||
        !["freshman", "bigbrod"].includes(d.role) || typeof d.step !== "string" ||
        !Array.isArray(d.order) || !d.order.every((id: unknown) => typeof id === "string") ||
        !d.answers || typeof d.answers !== "object" || Array.isArray(d.answers)) return null;
    const { room, role, step, order } = d;
    const answers: Ballot["answers"] = {};
    for (const [id, value] of Object.entries<unknown>(d.answers)) {
      if (d.version === 1 && typeof value === "string") answers[id] = { first: value };
      else if (d.version === 2 && value && typeof value === "object" &&
          "first" in value && typeof value.first === "string") {
        const second = "second" in value && typeof value.second === "string" ? value.second : null;
        answers[id] = { first: value.first, second };
      } else return null;
    }
    const ballot = reconcile(data, { room, role, answers, step, order });
    const removed = Object.keys(answers).length - Object.keys(ballot.answers).length;
    if (removed) ballot.step = awards(data.categories, role).find(c => !ballot.answers[c.id])?.id || "review";
    const removedSeconds = Object.entries(answers).filter(([id, a]) => a.second && !ballot.answers[id]?.second).length;
    return { ballot, removed, removedSeconds };
  } catch { return null; }
}
