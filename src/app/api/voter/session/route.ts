import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  getAuthenticatedVoter,
  getVoterCookieOptions,
  VOTER_COOKIE_NAME,
} from "@/lib/voter-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data: settings, error: settingsErr } = await supabase
      .from("survey_settings")
      .select("run_id")
      .eq("id", 1)
      .single();

    if (settingsErr || !settings) {
      return NextResponse.json({ authenticated: false, email: null, already_voted: false, submission: null });
    }

    const session = await getAuthenticatedVoter(settings.run_id);
    if (!session) {
      return NextResponse.json({ authenticated: false, email: null, already_voted: false, submission: null });
    }

    const { data: existingSub } = await supabase
      .from("submissions")
      .select("id, room_no, voter_role, created_at, receipt_sent_at")
      .ilike("voter_email", session.email)
      .maybeSingle();

    return NextResponse.json({
      authenticated: true,
      email: session.email,
      already_voted: Boolean(existingSub),
      submission: existingSub
        ? {
            id: existingSub.id,
            room_no: existingSub.room_no,
            voter_role: existingSub.voter_role,
            submitted_at: existingSub.created_at,
            receipt_sent_at: existingSub.receipt_sent_at,
          }
        : null,
    });
  } catch (err) {
    console.error("GET /api/voter/session error:", err);
    return NextResponse.json({ authenticated: false, email: null, already_voted: false, submission: null });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(VOTER_COOKIE_NAME, "", {
    ...getVoterCookieOptions(),
    maxAge: 0,
  });
  return res;
}
