import { NextResponse } from "next/server";
import { z } from "zod";
import { sendVoteReceiptEmail } from "@/lib/mailer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { Category, Occupant } from "@/lib/types";
import { getAuthenticatedVoter } from "@/lib/voter-auth";

export const dynamic = "force-dynamic";

const voteSchema = z.object({
  voter_token: z.string().min(4).max(128).optional(),
  room_no: z.string().min(1).max(32),
  voter_role: z.enum(["freshman", "bigbrod"]),
  votes: z
    .array(
      z.object({
        category_id: z.string().uuid(),
        occupant_id: z.string().uuid(),
        second_occupant_id: z.string().uuid().nullable().optional(),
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

    const { room_no, voter_role, votes } = parsed.data;
    const supabase = getSupabaseAdmin();

    const [settingsRes, categoriesRes, occupantsRes] = await Promise.all([
      supabase.from("survey_settings").select("*").eq("id", 1).single(),
      supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.from("occupants").select("*").eq("is_active", true),
    ]);

    if (settingsRes.error || !settingsRes.data) {
      return NextResponse.json({ error: "Survey configuration unavailable." }, { status: 500 });
    }
    const settings = settingsRes.data;
    if (!settings.is_open) {
      return NextResponse.json({ error: "Voting is currently closed." }, { status: 403 });
    }

    const session = await getAuthenticatedVoter(settings.run_id);
    if (!session) {
      return NextResponse.json(
        { error: "Please verify your email address before submitting." },
        { status: 401 }
      );
    }

    const voterEmail = session.email;
    const secondChoiceEnabled = Boolean(settings.enable_second_choice);

    const rooms: string[] = Array.isArray(settings.rooms)
      ? settings.rooms.map(String)
      : [];
    if (rooms.length > 0 && !rooms.includes(room_no)) {
      return NextResponse.json({ error: "Selected room number is invalid." }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("submissions")
      .select("id, created_at")
      .ilike("voter_email", voterEmail)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error: "A ballot has already been submitted for this email.",
          submission_id: existing.id,
          submitted_at: existing.created_at,
        },
        { status: 409 }
      );
    }

    const activeCategories: Category[] = categoriesRes.data ?? [];
    const categoryMap = new Map<string, Category>(activeCategories.map((c) => [c.id, c]));
    const occupantMap = new Map<string, Occupant>(
      (occupantsRes.data ?? []).map((o: Occupant) => [o.id, o])
    );

    const eligibleCategories = activeCategories.filter((c) =>
      isVoterEligible(voter_role, c.voter_eligibility)
    );

    const deduped = new Map<string, { first: string; second: string | null }>();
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

      let secondId: string | null = null;
      if (secondChoiceEnabled && v.second_occupant_id) {
        if (v.second_occupant_id === v.occupant_id) {
          return NextResponse.json(
            { error: `Choose two different people for "${cat.title}".` },
            { status: 400 }
          );
        }
        const occ2 = occupantMap.get(v.second_occupant_id);
        if (!occ2) {
          return NextResponse.json(
            { error: "One or more selected 2nd choices are no longer active." },
            { status: 400 }
          );
        }
        if (!isNomineeEligible(occ2.role, cat.nominee_pool)) {
          return NextResponse.json(
            { error: `${occ2.full_name} is not eligible for "${cat.title}".` },
            { status: 400 }
          );
        }
        secondId = occ2.id;
      }

      deduped.set(v.category_id, { first: occ.id, second: secondId });
    }

    if (deduped.size !== eligibleCategories.length) {
      return NextResponse.json(
        { error: "Please complete all eligible award categories before submitting." },
        { status: 400 }
      );
    }

    const { data: submission, error: subError } = await supabase
      .from("submissions")
      .insert({
        voter_token: `email:${voterEmail}`,
        voter_email: voterEmail,
        room_no,
        voter_role,
      })
      .select("id, created_at")
      .single();

    if (subError || !submission) {
      if (subError?.code === "23505") {
        return NextResponse.json(
          { error: "A ballot has already been submitted for this email." },
          { status: 409 }
        );
      }
      throw subError;
    }

    const voteRows: Array<{
      submission_id: string;
      category_id: string;
      occupant_id: string;
      choice_rank: 1 | 2;
    }> = [];

    for (const [category_id, pair] of deduped.entries()) {
      voteRows.push({
        submission_id: submission.id,
        category_id,
        occupant_id: pair.first,
        choice_rank: 1,
      });
      if (secondChoiceEnabled && pair.second) {
        voteRows.push({
          submission_id: submission.id,
          category_id,
          occupant_id: pair.second,
          choice_rank: 2,
        });
      }
    }

    const { error: votesError } = await supabase.from("votes").insert(voteRows);
    if (votesError) {
      await supabase.from("submissions").delete().eq("id", submission.id);
      throw votesError;
    }

    const picks = eligibleCategories.map((cat) => {
      const pair = deduped.get(cat.id);
      const occ1 = pair?.first ? occupantMap.get(pair.first) : undefined;
      const occ2 = pair?.second ? occupantMap.get(pair.second) : undefined;
      return {
        categoryTitle: cat.title,
        nomineeName: occ1?.full_name ?? "Selected occupant",
        nomineeRoom: occ1?.room_no ?? "-",
        secondNomineeName: occ2?.full_name ?? null,
        secondNomineeRoom: occ2?.room_no ?? null,
      };
    });

    let receiptSent = false;
    let receiptSentAt: string | null = null;
    try {
      await sendVoteReceiptEmail({
        to: voterEmail,
        surveyTitle: settings.title,
        semesterLabel: settings.semester_label,
        submissionId: submission.id,
        submittedAt: submission.created_at,
        roomNo: room_no,
        voterRole: voter_role,
        weightedScoring: secondChoiceEnabled,
        picks,
      });
      receiptSent = true;
      receiptSentAt = new Date().toISOString();
      await supabase
        .from("submissions")
        .update({ receipt_sent_at: receiptSentAt })
        .eq("id", submission.id);
    } catch (mailErr) {
      console.error("Vote recorded, but receipt email failed:", mailErr);
    }

    return NextResponse.json({
      ok: true,
      submission_id: submission.id,
      votes_recorded: deduped.size,
      total_vote_rows: voteRows.length,
      submitted_at: submission.created_at,
      voter_email: voterEmail,
      receipt_sent: receiptSent,
      receipt_sent_at: receiptSentAt,
    });
  } catch (err) {
    console.error("POST /api/vote error:", err);
    return NextResponse.json(
      { error: "Unable to record your ballot. Please try again." },
      { status: 500 }
    );
  }
}
