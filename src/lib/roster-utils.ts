import type { Occupant } from "./types";

const key = (s: string) => s.normalize("NFC").toLowerCase().trim().replace(/[\s._-]+/gu, " ");
export function photoMatches(filename: string, people: Occupant[]) {
  const stem = key(filename.replace(/\.[^.]+$/, ""));
  return people.filter(p => stem && [p.id, p.full_name, p.nickname].some(n => n && key(n) === stem));
}

export function parseRoster(text: string, rooms: string[], people: Occupant[]) {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const delimiter = source.split("\n")[0].includes("\t") ? "\t" : ",";
  const rows: { fields: string[]; line: number; error: string }[] = [];
  let fields: string[] = [];
  let value = "", error = "";
  let quoted = false, closed = false, line = 1, start = 1;
  for (let i = 0; i <= source.length; i++) {
    const c = source[i];
    if (quoted && c !== undefined) {
      if (c === '"') {
        if (source[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else { value += c; if (c === "\n") line++; }
    } else if (c === delimiter || c === "\n" || c === undefined) {
      fields.push(value.trim());
      value = ""; closed = false;
      if (c === delimiter) continue;
      if (quoted) error = "Unclosed quote";
      if (fields.length > 1 || fields[0] || error) rows.push({ fields, line: start, error });
      fields = []; error = ""; start = ++line;
    } else if (c === '"' && !value.trim() && !closed) quoted = true;
    else {
      if (c === '"' || (closed && c.trim())) error = "Invalid quoting";
      value += c;
    }
  }
  if (rows[0]?.fields.join(",").toLowerCase() === "full_name,nickname,room_no,role") rows.shift();
  const taken = new Set(people.map(p => key(p.full_name)));
  return rows.map(({ fields, line, error }) => {
    const [full_name = "", nickname = "", room_no = "", role = ""] = fields;
    const item = { full_name, nickname: nickname || null, room_no, role: role.toLowerCase() };
    const issue = error || (fields.length !== 4 ? "Expected four fields" :
      !full_name || full_name.length > 120 ? "Check full name" : nickname.length > 60 ? "Nickname too long" :
      !rooms.includes(room_no) ? "Unknown room" : !["freshman", "bigbrod"].includes(item.role) ? "Unknown role" : "");
    const duplicate = taken.has(key(full_name));
    if (!issue) taken.add(key(full_name));
    return { line, item, issue, duplicate };
  });
}
