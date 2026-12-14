#!/usr/bin/env node
/**
 * Idempotent seed script for Molave Happy Hour Awards.
 * Seeds dynamic categories, demo occupants (fictional names only), and sample votes
 * if the database is currently empty.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

// Load .env.local
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DEFAULT_CATEGORIES = [
  { title: "Virgin Coconut Oil", description: "Pinaka-pure sa dorm.", sort_order: 1, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Human Lawnmower", description: "Paspas mag grass cut.", sort_order: 2, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Bana ng Lahat", description: "Crush ng lahat.", sort_order: 3, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Sleeping Beauty", description: "Naka posing bisag matug ug bisag asa matug.", sort_order: 4, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Baygon Katol", description: "“Katlon” moments sa dorm.", sort_order: 5, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Time Bomb", description: "Certified CR legend.", sort_order: 6, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Megaphone", description: "Talkative — hallway broadcast station.", sort_order: 7, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Tanauan Festival", description: "Mutan-aw ra pag naay trabahuon.", sort_order: 8, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Silent Mode", description: "Pinakadili sabaan sa dorm.", sort_order: 9, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Nocturnal", description: "Dili matug — 3 AM study/gaming shift.", sort_order: 10, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Touch Me Not", description: "Dili magpada-touch, lowkey solo mode.", sort_order: 11, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Ma Flat One Jud Ka Ana Dai", description: "Sigeg tuon ug bright.", sort_order: 12, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Bahaw Hunter", description: "The title speaks for itself haha.", sort_order: 13, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Bathroom DJ Award", description: "Gapa-music basta maligo.", sort_order: 14, voter_eligibility: "all", nominee_pool: "all" },
  { title: "ML Major Award", description: "Whenever, wherever, forever ML.", sort_order: 15, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Interior Designer Award", description: "Pinaka-chada, organized, ug aesthetic og bedspace sa tanan.", sort_order: 16, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Perfume Commerce Award", description: "Pwede na dili maligo basta ligo sa pahumot ug alcohol.", sort_order: 17, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Ghost Encounter Award", description: "Dormmate nimo pero panagsa ra makit-an, murag anino.", sort_order: 18, voter_eligibility: "all", nominee_pool: "all" },
  { title: "Freshman of the Year Award", description: "Exclusive for Non-Freshman / Bigbrod voters.", sort_order: 19, voter_eligibility: "non_freshman", nominee_pool: "freshman" },
  { title: "Bigbrod of the Year Award", description: "Exclusive for Freshman voters.", sort_order: 20, voter_eligibility: "freshman", nominee_pool: "bigbrod" },
];

const DEMO_OCCUPANTS = [
  { full_name: "Alvarez, Miguel R.", nickname: "Migs", room_no: "1", role: "bigbrod" },
  { full_name: "Bautista, Paolo D.", nickname: "Pao", room_no: "1", role: "freshman" },
  { full_name: "Castillo, Rafael M.", nickname: "Raf", room_no: "2", role: "freshman" },
  { full_name: "Dela Cruz, Gabriel S.", nickname: "Gab", room_no: "2", role: "bigbrod" },
  { full_name: "Espino, Kenji T.", nickname: "Ken", room_no: "3", role: "freshman" },
  { full_name: "Fernandez, Lucas A.", nickname: "Luke", room_no: "3", role: "bigbrod" },
  { full_name: "Garcia, Nathan P.", nickname: "Nate", room_no: "4", role: "freshman" },
  { full_name: "Hernandez, Carlo J.", nickname: "Caloy", room_no: "4", role: "freshman" },
  { full_name: "Ilagan, Matteo V.", nickname: "Matt", room_no: "5", role: "bigbrod" },
  { full_name: "Jimenez, Andrei K.", nickname: "Drei", room_no: "5", role: "freshman" },
  { full_name: "Lim, Cedric L.", nickname: "Ced", room_no: "6", role: "freshman" },
  { full_name: "Mendoza, Tristan B.", nickname: "Tris", room_no: "6", role: "bigbrod" },
  { full_name: "Navarro, Joaquin E.", nickname: "Wacks", room_no: "7", role: "freshman" },
  { full_name: "Ocampo, Joshua C.", nickname: "Josh", room_no: "7", role: "freshman" },
  { full_name: "Pascual, Daniel F.", nickname: "Dan", room_no: "8", role: "bigbrod" },
  { full_name: "Ramos, Ethan G.", nickname: "Eths", room_no: "8", role: "freshman" },
  { full_name: "Santos, Lorenzo N.", nickname: "Enzo", room_no: "9", role: "freshman" },
  { full_name: "Torres, Adrian H.", nickname: "Ian", room_no: "9", role: "bigbrod" },
  { full_name: "Valdez, Nico Q.", nickname: "Nic", room_no: "10", role: "freshman" },
  { full_name: "Villanueva, Sean W.", nickname: "Sean", room_no: "10", role: "bigbrod" },
];

async function main() {
  const { count: catCount } = await supabase
    .from("categories")
    .select("*", { count: "exact", head: true });

  let categories = [];
  if (!catCount || catCount === 0) {
    const { data, error } = await supabase
      .from("categories")
      .insert(DEFAULT_CATEGORIES)
      .select("*");
    if (error) throw error;
    categories = data;
    console.log(`Seeded ${categories.length} dynamic categories.`);
  } else {
    const { data } = await supabase.from("categories").select("*");
    categories = data ?? [];
    console.log(`Categories already present (${categories.length}); skipping.`);
  }

  const { count: occCount } = await supabase
    .from("occupants")
    .select("*", { count: "exact", head: true });

  let occupants = [];
  if (!occCount || occCount === 0) {
    // Use crisp neutral monochrome avatar portraits so every card visibly demonstrates photo UX
    const withPhotos = DEMO_OCCUPANTS.map((o) => {
      const seed = encodeURIComponent(o.full_name);
      return {
        ...o,
        photo_url: `https://api.dicebear.com/9.x/notionists-neutral/png?seed=${seed}&size=256&backgroundColor=f4f4f5`,
      };
    });
    const { data, error } = await supabase
      .from("occupants")
      .insert(withPhotos)
      .select("*");
    if (error) throw error;
    occupants = data;
    console.log(`Seeded ${occupants.length} demo occupants with portraits.`);
  } else {
    const { data } = await supabase.from("occupants").select("*");
    occupants = data ?? [];
    console.log(`Occupants already present (${occupants.length}); skipping.`);
  }

  // Seed 14 realistic demo ballots so Admin Top 3 & Pie Charts work out of the box (clearable in 1 click)
  const { count: subCount } = await supabase
    .from("submissions")
    .select("*", { count: "exact", head: true });

  if (!subCount || subCount === 0) {
    const freshmen = occupants.filter((o) => o.role === "freshman");
    const bigbrods = occupants.filter((o) => o.role === "bigbrod");
    const demoVoters = [
      { room: "1", role: "freshman" },
      { room: "1", role: "bigbrod" },
      { room: "2", role: "freshman" },
      { room: "2", role: "freshman" },
      { room: "3", role: "bigbrod" },
      { room: "4", role: "freshman" },
      { room: "4", role: "bigbrod" },
      { room: "5", role: "freshman" },
      { room: "6", role: "bigbrod" },
      { room: "7", role: "freshman" },
      { room: "8", role: "freshman" },
      { room: "8", role: "bigbrod" },
      { room: "9", role: "freshman" },
      { room: "10", role: "bigbrod" },
    ];

    let totalVotes = 0;
    for (let i = 0; i < demoVoters.length; i++) {
      const voter = demoVoters[i];
      const { data: sub, error: subErr } = await supabase
        .from("submissions")
        .insert({
          voter_token: `demo-seed-voter-${i + 1}`,
          room_no: voter.room,
          voter_role: voter.role,
        })
        .select("id")
        .single();
      if (subErr) throw subErr;

      const voteRows = [];
      for (let cIdx = 0; cIdx < categories.length; cIdx++) {
        const cat = categories[cIdx];
        if (cat.voter_eligibility === "freshman" && voter.role !== "freshman") continue;
        if (cat.voter_eligibility === "non_freshman" && voter.role !== "bigbrod") continue;

        const pool =
          cat.nominee_pool === "freshman"
            ? freshmen
            : cat.nominee_pool === "bigbrod"
            ? bigbrods
            : occupants;
        if (pool.length === 0) continue;

        // Deterministic weighted distribution so every category has a clear #1, #2, #3 + tail slices
        const pickSeed = (i * 7 + cIdx * 3) % 10;
        let targetIdx;
        if (pickSeed < 4) targetIdx = cIdx % pool.length; // front-runner (~40%)
        else if (pickSeed < 7) targetIdx = (cIdx + 3) % pool.length; // #2 (~30%)
        else if (pickSeed < 9) targetIdx = (cIdx + 7) % pool.length; // #3 (~20%)
        else targetIdx = (cIdx + i + 11) % pool.length; // tail (~10%)

        voteRows.push({
          submission_id: sub.id,
          category_id: cat.id,
          occupant_id: pool[targetIdx].id,
        });
      }

      const { error: vErr } = await supabase.from("votes").insert(voteRows);
      if (vErr) throw vErr;
      totalVotes += voteRows.length;
    }
    console.log(`Seeded ${demoVoters.length} demo ballots (${totalVotes} votes).`);
  } else {
    console.log(`Submissions already present (${subCount}); skipping.`);
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
