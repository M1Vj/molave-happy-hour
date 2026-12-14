import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type {
  AdminResultsPayload,
  Category,
  CategoryResult,
  NomineeTally,
  Occupant,
} from "@/lib/types";

export const dynamic = "force-dynamic";

function isNomineeInPool(role: Occupant["role"], pool: Category["nominee_pool"]): boolean {
  if (pool === "all") return true;
  return role === pool;
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();

    const [settingsRes, categoriesRes, occupantsRes, submissionsRes, votesRes] =
      await Promise.all([
        supabase.from("survey_settings").select("*").eq("id", 1).single(),
        supabase
          .from("categories")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true })
          .order("id", { ascending: true }),
        supabase
          .from("occupants")
          .select("*")
          .order("room_no", { ascending: true })
          .order("full_name", { ascending: true })
          .order("id", { ascending: true }),
        supabase
          .from("submissions")
          .select("id, room_no, voter_role, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("votes")
          .select("category_id, occupant_id, submission_id, choice_rank"),
      ]);

    if (settingsRes.error) throw settingsRes.error;
    if (categoriesRes.error) throw categoriesRes.error;
    if (occupantsRes.error) throw occupantsRes.error;
    if (submissionsRes.error) throw submissionsRes.error;
    if (votesRes.error) throw votesRes.error;

    const settings = settingsRes.data;
    const weighted = Boolean(settings.enable_second_choice);
    const scoring_mode = weighted ? "weighted_2_1" : "first_choice_only";

    const categories: Category[] = categoriesRes.data ?? [];
    const occupants: Occupant[] = occupantsRes.data ?? [];
    const submissions = submissionsRes.data ?? [];
    const allVotes = votesRes.data ?? [];

    const occupantMap = new Map<string, Occupant>(occupants.map((o) => [o.id, o]));
    const activeOccupants = occupants.filter((o) => o.is_active);

    // Group votes per category -> occupant with first/second counts
    // When enable_second_choice is FALSE, normalize scoring strictly to 1st choice only (1 pt each, 2nd choice removed).
    const tallyByCategory = new Map<
      string,
      Map<string, { score: number; first: number; second: number }>
    >();
    const ballotsByCategory = new Map<string, Set<string>>();

    let totalEffectiveVotesCast = 0;

    for (const v of allVotes) {
      const rank = v.choice_rank === 2 ? 2 : 1;
      if (rank === 1) {
        let ballotSet = ballotsByCategory.get(v.category_id);
        if (!ballotSet) {
          ballotSet = new Set<string>();
          ballotsByCategory.set(v.category_id, ballotSet);
        }
        ballotSet.add(v.submission_id);
      }
      if (!weighted && rank === 2) {
        // Normalized mode: exclude all 2nd-choice scores
        continue;
      }

      const points = weighted ? (rank === 1 ? 2 : 1) : 1;
      totalEffectiveVotesCast += points;

      let inner = tallyByCategory.get(v.category_id);
      if (!inner) {
        inner = new Map();
        tallyByCategory.set(v.category_id, inner);
      }
      const cur = inner.get(v.occupant_id) ?? { score: 0, first: 0, second: 0 };
      cur.score += points;
      if (rank === 1) cur.first += 1;
      else cur.second += 1;
      inner.set(v.occupant_id, cur);
    }

    const categoryResults: CategoryResult[] = categories.map((category) => {
      const tallyMap = tallyByCategory.get(category.id) ?? new Map();
      let totalScore = 0;
      for (const entry of tallyMap.values()) totalScore += entry.score;

      const positiveEntries = Array.from(tallyMap.entries())
        .filter(([, entry]) => entry.score > 0)
        .map(([occupantId, entry]) => ({
          occupant: occupantMap.get(occupantId),
          occupantId,
          score: entry.score,
          first: entry.first,
          second: entry.second,
        }))
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          const nameA = a.occupant?.nickname || a.occupant?.full_name || "";
          const nameB = b.occupant?.nickname || b.occupant?.full_name || "";
          const nameCmp = nameA.localeCompare(nameB);
          if (nameCmp !== 0) return nameCmp;
          const roomCmp = (a.occupant?.room_no || "").localeCompare(
            b.occupant?.room_no || "",
            undefined,
            { numeric: true }
          );
          if (roomCmp !== 0) return roomCmp;
          return a.occupantId.localeCompare(b.occupantId);
        });

      const scoreFreq = new Map<number, number>();
      for (const e of positiveEntries) {
        scoreFreq.set(e.score, (scoreFreq.get(e.score) ?? 0) + 1);
      }

      let currentRank = 0;
      let prevScore = -1;
      const breakdown: NomineeTally[] = positiveEntries.map((entry, idx) => {
        if (entry.score !== prevScore) {
          currentRank = idx + 1;
          prevScore = entry.score;
        }
        return {
          rank: currentRank,
          tied: (scoreFreq.get(entry.score) ?? 0) > 1,
          occupant_id: entry.occupantId,
          full_name: entry.occupant?.full_name ?? "Removed Occupant",
          nickname: entry.occupant?.nickname ?? null,
          room_no: entry.occupant?.room_no ?? "-",
          role: entry.occupant?.role ?? "freshman",
          photo_url: entry.occupant?.photo_url ?? null,
          is_active: entry.occupant?.is_active ?? false,
          votes: entry.score,
          first_choice_votes: entry.first,
          second_choice_votes: weighted ? entry.second : 0,
          percentage:
            totalScore > 0 ? Math.round((entry.score / totalScore) * 1000) / 10 : null,
        };
      });

      const votedIds = new Set(breakdown.map((b) => b.occupant_id));
      const eligiblePool = activeOccupants.filter((o) =>
        isNomineeInPool(o.role, category.nominee_pool)
      );

      const zeroEntries: NomineeTally[] = eligiblePool
        .filter((o) => !votedIds.has(o.id))
        .sort((a, b) => {
          const nameCmp = a.full_name.localeCompare(b.full_name);
          if (nameCmp !== 0) return nameCmp;
          return a.id.localeCompare(b.id);
        })
        .map((o) => ({
          rank: null,
          tied: false,
          occupant_id: o.id,
          full_name: o.full_name,
          nickname: o.nickname,
          room_no: o.room_no,
          role: o.role,
          photo_url: o.photo_url,
          is_active: o.is_active,
          votes: 0,
          first_choice_votes: 0,
          second_choice_votes: 0,
          percentage: totalScore > 0 ? 0 : null,
        }));

      return {
        category,
        total_votes: totalScore,
        ballot_count: ballotsByCategory.get(category.id)?.size ?? 0,
        eligible_nominee_count: eligiblePool.length,
        top_three: breakdown.filter((b) => b.rank !== null && b.rank <= 3),
        breakdown,
        all_nominees: [...breakdown, ...zeroEntries],
      };
    });

    const configuredRooms: string[] = Array.isArray(settings.rooms)
      ? settings.rooms.map(String)
      : [];
    const roomCounts = new Map<string, number>();
    for (const r of configuredRooms) roomCounts.set(r, 0);
    for (const s of submissions) {
      roomCounts.set(s.room_no, (roomCounts.get(s.room_no) ?? 0) + 1);
    }

    const totalSubmissions = submissions.length;
    const participation_by_room = Array.from(roomCounts.entries()).map(
      ([room_no, count]) => ({
        room_no,
        submissions: count,
        percentage:
          totalSubmissions > 0
            ? Math.round((count / totalSubmissions) * 1000) / 10
            : 0,
      })
    );

    const roomsReporting = configuredRooms.filter(
      (r) => (roomCounts.get(r) ?? 0) > 0
    ).length;

    const freshmanCount = submissions.filter((s) => s.voter_role === "freshman").length;
    const bigbrodCount = submissions.filter((s) => s.voter_role === "bigbrod").length;
    const participation_by_role = [
      {
        role: "freshman" as const,
        label: "Freshman",
        submissions: freshmanCount,
        percentage:
          totalSubmissions > 0
            ? Math.round((freshmanCount / totalSubmissions) * 1000) / 10
            : 0,
      },
      {
        role: "bigbrod" as const,
        label: "Bigbrod",
        submissions: bigbrodCount,
        percentage:
          totalSubmissions > 0
            ? Math.round((bigbrodCount / totalSubmissions) * 1000) / 10
            : 0,
      },
    ];

    const activeCategories = categories.filter((c) => c.is_active);
    const occupantsWithPhotos = activeOccupants.filter((o) => Boolean(o.photo_url)).length;

    let eligibleTotal = 0;
    for (const s of submissions) {
      const eligible = activeCategories.filter(
        (c) =>
          c.voter_eligibility === "all" ||
          (c.voter_eligibility === "freshman" && s.voter_role === "freshman") ||
          (c.voter_eligibility === "non_freshman" && s.voter_role === "bigbrod")
      ).length;
      eligibleTotal += eligible;
    }
    const firstChoiceCount = allVotes.filter((v) => v.choice_rank !== 2).length;
    const avgCompletionRate =
      eligibleTotal > 0
        ? Math.min(100, Math.round((firstChoiceCount / eligibleTotal) * 1000) / 10)
        : 0;

    const payload: AdminResultsPayload = {
      generated_at: new Date().toISOString(),
      scoring_mode,
      settings,
      summary: {
        total_submissions: totalSubmissions,
        total_votes_cast: totalEffectiveVotesCast,
        rooms_reporting: roomsReporting,
        total_rooms: configuredRooms.length,
        active_categories: activeCategories.length,
        active_occupants: activeOccupants.length,
        occupants_with_photos: occupantsWithPhotos,
        avg_completion_rate: avgCompletionRate,
        last_submission_at: submissions[0]?.created_at ?? null,
      },
      participation_by_room,
      participation_by_role,
      categories: categoryResults,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/admin/results error:", err);
    return NextResponse.json({ error: "Failed to load results." }, { status: 500 });
  }
}
