import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { Category, Occupant } from "@/lib/types";

export const dynamic = "force-dynamic";

const voteSchema = z.object({
  voter_token: z.string().min(8).max(128),
  room_no: z.string().min(1).max(32),
  voter_role: z.enum(["freshman", "bigbrod"]),
  votes: z
    .array(
      z.object({
        category_id: z.string().uuid(),
        occupant_id: z.string().uuid(),
      })
    )
    .min(1, "Please cast at least one vote before submitting."),
});

function isVoterEligible(
  voterRole: "freshman" | "bigbrod",
  eligibility: Category["voter_eligibility"]
): boolean {
  if (eligibility === "all") return true;
  if (eligibility === "freshman") return voterRole === "freshman";
  if (eligibility === "non_freshman") return voterRole === "bigbrod";
  return false;
}

function isNomineeEligible(
  occupantRole: Occupant["role"],
  pool: Category["nominee_pool"]
): boolean {
  if (pool === "all") return true;
  return occupantRole === pool;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = voteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid ballot payload." },
        { status: 400 }
      );
    }

    const { voter_token, room_no, voter_role, votes } = parsed.data;
    const supabase = getSupabaseAdmin();

    const [settingsRes, categoriesRes, occupantsRes] = await Promise.all([
      supabase.from("survey_settings").select("*").eq("id", 1).single(),
      supabase.from("categories").select("*").eq("is_active", true),
      supabase.from("occupants").select("*").eq("is_active", true),
    ]);

    if (settingsRes.error || !settingsRes.data) {
      return NextResponse.json({ error: "Survey configuration unavailable." }, { status: 500 });
    }
    if (!settingsRes.data.is_open) {
      return NextResponse.json(
        { error: "Voting is currently closed." },
        { status: 403 }
      );
    }

    const rooms: string[] = Array.isArray(settingsRes.data.rooms)
      ? settingsRes.data.rooms.map(String)
      : [];
    if (rooms.length > 0 && !rooms.includes(room_no)) {
      return NextResponse.json({ error: "Selected room number is invalid." }, { status: 400 });
    }

    const effectiveToken = voter_token;

    const { data: existing } = await supabase
      .from("submissions")
      .select("id, created_at")
      .eq("voter_token", effectiveToken)
      .maybeSingle();

    if (existing) {
      if (settingsRes.data.allow_multiple_submissions) {
        // Idempotent retry of the exact same ballot attempt when multiple ballots are allowed
        return NextResponse.json({
          ok: true,
          submission_id: existing.id,
          votes_recorded: votes.length,
          submitted_at: existing.created_at,
        });
      }
      return NextResponse.json(
        { error: "A ballot has already been submitted from this device." },
        { status: 409 }
      );
    }

    const categoryMap = new Map<string, Category>(
      (categoriesRes.data ?? []).map((c: Category) => [c.id, c])
    );
    const occupantMap = new Map<string, Occupant>(
      (occupantsRes.data ?? []).map((o: Occupant) => [o.id, o])
    );

    const deduped = new Map<string, string>();
    for (const v of votes) {
      const cat = categoryMap.get(v.category_id);
      if (!cat) {
        return NextResponse.json(
          { error: "One or more selected categories are no longer active." },
          { status: 400 }
        );
      }
      if (!isVoterEligible(voter_role, cat.voter_eligibility)) {
        return NextResponse.json(
          { error: `You are not eligible to vote in "${cat.title}".` },
          { status: 400 }
        );
      }
      const occ = occupantMap.get(v.occupant_id);
      if (!occ) {
        return NextResponse.json(
          { error: "One or more selected nominees are no longer active." },
          { status: 400 }
        );
      }
      if (!isNomineeEligible(occ.role, cat.nominee_pool)) {
        return NextResponse.json(
          { error: `${occ.full_name} is not eligible for "${cat.title}".` },
          { status: 400 }
        );
      }
      deduped.set(v.category_id, v.occupant_id);
    }

    const { data: submission, error: subError } = await supabase
      .from("submissions")
      .insert({
        voter_token: effectiveToken,
        room_no,
        voter_role,
      })
      .select("id, created_at")
      .single();

    if (subError || !submission) {
      if (subError?.code === "23505") {
        return NextResponse.json(
          { error: "A ballot has already been submitted from this device." },
          { status: 409 }
        );
      }
      throw subError;
    }

    const voteRows = Array.from(deduped.entries()).map(([category_id, occupant_id]) => ({
      submission_id: submission.id,
      category_id,
      occupant_id,
    }));

    const { error: votesError } = await supabase.from("votes").insert(voteRows);
    if (votesError) {
      await supabase.from("submissions").delete().eq("id", submission.id);
      throw votesError;
    }

    return NextResponse.json({
      ok: true,
      submission_id: submission.id,
      votes_recorded: voteRows.length,
      submitted_at: submission.created_at,
    });
  } catch (err) {
    console.error("POST /api/vote error:", err);
    return NextResponse.json(
      { error: "Unable to record your ballot. Please try again." },
      { status: 500 }
    );
  }
}
