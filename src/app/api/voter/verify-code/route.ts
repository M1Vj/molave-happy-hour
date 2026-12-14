import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  createVoterSessionToken,
  getVoterCookieOptions,
  hashVerificationCode,
  normalizeEmail,
  timingSafeHexEqual,
  VOTER_COOKIE_NAME,
} from "@/lib/voter-auth";

export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 5;

const verifySchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const email = normalizeEmail(parsed.data.email);
    const code = parsed.data.code;
    const supabase = getSupabaseAdmin();

    const { data: settings, error: settingsErr } = await supabase
      .from("survey_settings")
      .select("run_id, is_open")
      .eq("id", 1)
      .single();

    if (settingsErr || !settings) {
      return NextResponse.json({ error: "Survey configuration unavailable." }, { status: 500 });
    }
    if (!settings.is_open) {
      return NextResponse.json({ error: "Voting is currently closed." }, { status: 403 });
    }

    const { data: record, error: recErr } = await supabase
      .from("email_verifications")
      .select("*")
      .eq("email", email)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recErr) throw recErr;
    if (!record) {
      return NextResponse.json(
        { error: "No active code found. Request a new verification code." },
        { status: 400 }
      );
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "This code has expired. Request a new verification code." },
        { status: 400 }
      );
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many incorrect attempts. Request a new verification code." },
        { status: 429 }
      );
    }

    const candidateHash = hashVerificationCode(email, code);
    if (!timingSafeHexEqual(candidateHash, record.code_hash)) {
      const nextAttempts = record.attempts + 1;
      await supabase
        .from("email_verifications")
        .update({ attempts: nextAttempts })
        .eq("id", record.id);
      const remaining = Math.max(0, MAX_ATTEMPTS - nextAttempts);
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`
              : "Too many incorrect attempts. Request a new verification code.",
        },
        { status: 401 }
      );
    }

    // Mark consumed
    await supabase
      .from("email_verifications")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", record.id);

    // Check if this verified email already submitted a ballot
    const { data: existingSub } = await supabase
      .from("submissions")
      .select("id, room_no, voter_role, created_at, receipt_sent_at")
      .ilike("voter_email", email)
      .maybeSingle();

    const token = createVoterSessionToken(email, settings.run_id);
    const res = NextResponse.json({
      ok: true,
      email,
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
    res.cookies.set(VOTER_COOKIE_NAME, token, getVoterCookieOptions());
    return res;
  } catch (err) {
    console.error("POST /api/voter/verify-code error:", err);
    return NextResponse.json(
      { error: "Unable to verify code. Please try again." },
      { status: 500 }
    );
  }
}
