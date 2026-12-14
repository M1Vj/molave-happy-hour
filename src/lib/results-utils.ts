import type { AdminResultsPayload, CategoryResult, NomineeTally, ScoringMode } from "./types";

export function scoring(mode: ScoringMode) {
  return mode === "weighted_2_1"
    ? { weighted: true, unit: "pts", label: "Weighted: 2 pts / 1 pt" }
    : { weighted: false, unit: "votes", label: "Normalized: 1st choice only" };
}

export const percent = (votes: number, total: number) => total ? (100 * votes / total).toFixed(1) + "%" : "—";
export const timestamp = (iso: string) => new Date(iso).toLocaleString(undefined, {
  year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
export function consistent(result: CategoryResult) {
  const rows = result.all_nominees;
  return new Set(rows.map(r => r.occupant_id)).size === rows.length &&
    rows.every(r => r.full_name !== "Removed Occupant" && Number.isInteger(r.votes) && r.votes >= 0 &&
      r.rank === (r.votes ? 1 + rows.filter(o => o.votes > r.votes).length : null)) &&
    rows.reduce((sum, r) => sum + r.votes, 0) === result.total_votes &&
    result.breakdown.reduce((sum, r) => sum + r.votes, 0) === result.total_votes;
}
export function slicesFor(rows: NomineeTally[]) {
  const positive = rows.filter(row => row.votes > 0);
  function slice(members: NomineeTally[], pattern: number, name?: string) {
    return { members, pattern, name: name || members[0].full_name,
      key: members.map(p => p.occupant_id).join(","), votes: members.reduce((n, p) => n + p.votes, 0) };
  }
  let limit = positive.length;
  if (limit > 5) {
    limit = 4;
    while (limit && positive[limit - 1].votes === positive[limit].votes) limit--;
  }
  const parts = positive.slice(0, limit).map((p, i) => slice([p], [1, 6, 3, 7, 4][i]));
  if (!limit && positive.length) {
    const leaders = positive.filter(p => p.votes === positive[0].votes);
    parts.push(slice(leaders, 6, leaders.length + " nominees tied for first"));
    limit = leaders.length;
  }
  if (limit < positive.length) parts.push(slice(positive.slice(limit), 8, "Others (" + (positive.length - limit) + ")"));
  return parts;
}

function csvField(value: unknown) {
  const text = String(value ?? "");
  const prefix = /^[\t\r\n]|^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(text) ? "'" : "";
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}
export function resultsCSV(snapshot: AdminResultsPayload) {
  const { weighted } = scoring(snapshot.scoring_mode);
  const rows: unknown[][] = [["category_id", "category_title", "active", "voter_eligibility", "nominee_id",
    "full_name", "nickname", "room", "rank", "tied",
    ...(weighted ? ["first_choice_votes", "second_choice_votes", "points", "category_points"] : ["votes", "category_votes"]), "percent"]];
  for (const { category: c, total_votes, all_nominees } of snapshot.categories) {
    for (const p of all_nominees.length ? all_nominees : [null]) {
      rows.push([c.id, c.title, c.is_active, c.voter_eligibility, p?.occupant_id, p?.full_name,
        p?.nickname, p?.room_no, p?.rank, p?.tied,
        ...(weighted ? [p?.first_choice_votes ?? 0, p?.second_choice_votes ?? 0] : []), p?.votes ?? 0, total_votes,
        p && total_votes ? (p.votes * 100 / total_votes).toFixed(1) : ""]);
    }
  }
  return rows.map(row => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
