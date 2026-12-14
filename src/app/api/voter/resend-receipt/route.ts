import { NextResponse } from "next/server";
import { sendVoteReceiptEmail } from "@/lib/mailer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { Category, Occupant } from "@/lib/types";
import { getAuthenticatedVoter } from "@/lib/voter-auth";

export const dynamic = "force-dynamic";

const RESEND_COOLDOWN_SECONDS = 60;

export async function POST() {
  try {
    const supabase = getSupabaseAdmin();
    const { data: settings, error: settingsErr } = await supabase
      .from("survey_settings")
      .select("run_id, title, semester_label, enable_second_choice")
      .eq("id", 1)
      .single();

    if (settingsErr || !settings) {
      return NextResponse.json({ error: "Survey configuration unavailable." }, { status: 500 });
    }

    const session = await getAuthenticatedVoter(settings.run_id);
    if (!session) {
      return NextResponse.json({ error: "Sign in with your email first." }, { status: 401 });
    }

    const { data: submission, error: subErr } = await supabase
      .from("submissions")
      .select("id, room_no, voter_role, created_at, receipt_sent_at")
      .ilike("voter_email", session.email)
      .maybeSingle();

    if (subErr) throw subErr;
    if (!submission) {
      return NextResponse.json({ error: "No submitted ballot found for this email." }, { status: 404 });
    }

    if (submission.receipt_sent_at) {
      const elapsed = Math.floor((Date.now() - new Date(submission.receipt_sent_at).getTime()) / 1000);
      if (elapsed < RESEND_COOLDOWN_SECONDS) {
        const wait = RESEND_COOLDOWN_SECONDS - elapsed;
        return NextResponse.json(
          { error: `Receipt was just sent. Wait ${wait}s before resending.`, retry_after_seconds: wait },
          { status: 429 }
        );
      }
    }

    const [votesRes, catsRes, occsRes] = await Promise.all([
      supabase
        .from("votes")
        .select("category_id, occupant_id, choice_rank")
        .eq("submission_id", submission.id),
      supabase
        .from("categories")
        .select("id, title, sort_order")
        .order("sort_order", { ascending: true }),
      supabase.from("occupants").select("id, full_name, nickname, room_no"),
    ]);

    if (votesRes.error) throw votesRes.error;
    const catMap = new Map<string, Pick<Category, "id" | "title" | "sort_order">>(
      (catsRes.data ?? []).map((c) => [c.id, c])
    );
    const occMap = new Map<string, Pick<Occupant, "id" | "full_name" | "nickname" | "room_no">>(
      (occsRes.data ?? []).map((o) => [o.id, o])
    );

    const grouped = new Map<string, { first?: string; second?: string }>();
    for (const v of votesRes.data ?? []) {
      const slot = grouped.get(v.category_id) ?? {};
      if (v.choice_rank === 2) slot.second = v.occupant_id;
      else slot.first = v.occupant_id;
      grouped.set(v.category_id, slot);
    }

    const weightedScoring = Boolean(settings.enable_second_choice);
    const picks = Array.from(grouped.entries())
      .map(([catId, slot]) => {
        const cat = catMap.get(catId);
        const occ1 = slot.first ? occMap.get(slot.first) : undefined;
        const occ2 = weightedScoring && slot.second ? occMap.get(slot.second) : undefined;
        return {
          sortOrder: cat?.sort_order ?? 999,
          categoryTitle: cat?.title ?? "Award",
          nomineeName: occ1?.full_name ?? "Selected occupant",
          nomineeRoom: occ1?.room_no ?? "-",
          secondNomineeName: occ2?.full_name ?? null,
          secondNomineeRoom: occ2?.room_no ?? null,
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ sortOrder: _ignore, ...pick }) => pick);

    await sendVoteReceiptEmail({
      to: session.email,
      surveyTitle: settings.title,
      semesterLabel: settings.semester_label,
      submissionId: submission.id,
      submittedAt: submission.created_at,
      roomNo: submission.room_no,
      voterRole: submission.voter_role,
      weightedScoring,
      picks,
    });

    const sentAt = new Date().toISOString();
    await supabase
      .from("submissions")
      .update({ receipt_sent_at: sentAt })
      .eq("id", submission.id);

    return NextResponse.json({
      ok: true,
      email: session.email,
      receipt_sent_at: sentAt,
    });
  } catch (err) {
    console.error("POST /api/voter/resend-receipt error:", err);
    return NextResponse.json(
      { error: "Couldn’t send receipt email right now. Please try again." },
      { status: 502 }
    );
  }
}
