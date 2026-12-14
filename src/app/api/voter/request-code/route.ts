import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sendVerificationCodeEmail } from "@/lib/mailer";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { hashVerificationCode, normalizeEmail } from "@/lib/voter-auth";

export const dynamic = "force-dynamic";

const COOLDOWN_SECONDS = 45;
const CODE_TTL_MINUTES = 10;

const requestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Enter a valid email address." },
        { status: 400 }
      );
    }

    const email = normalizeEmail(parsed.data.email);
    const supabase = getSupabaseAdmin();

    const { data: settings, error: settingsErr } = await supabase
      .from("survey_settings")
      .select("title, semester_label, is_open")
      .eq("id", 1)
      .single();

    if (settingsErr || !settings) {
      return NextResponse.json({ error: "Survey configuration unavailable." }, { status: 500 });
    }
    if (!settings.is_open) {
      return NextResponse.json({ error: "Voting is currently closed." }, { status: 403 });
    }

    // Enforce per-email resend cooldown
    const { data: latest } = await supabase
      .from("email_verifications")
      .select("created_at")
      .eq("email", email)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latest?.created_at) {
      const elapsedSec = Math.floor((Date.now() - new Date(latest.created_at).getTime()) / 1000);
      if (elapsedSec < COOLDOWN_SECONDS) {
        const wait = COOLDOWN_SECONDS - elapsedSec;
        return NextResponse.json(
          {
            error: `Please wait ${wait} second${wait === 1 ? "" : "s"} before requesting another code.`,
            retry_after_seconds: wait,
          },
          { status: 429 }
        );
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashVerificationCode(email, code);
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString();

    const { data: inserted, error: insertErr } = await supabase
      .from("email_verifications")
      .insert({
        email,
        code_hash: codeHash,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (insertErr || !inserted) {
      throw insertErr;
    }

    try {
      await sendVerificationCodeEmail({
        to: email,
        code,
        surveyTitle: settings.title,
        semesterLabel: settings.semester_label,
      });
    } catch (mailErr) {
      await supabase.from("email_verifications").delete().eq("id", inserted.id);
      console.error("Failed sending verification code:", mailErr);
      return NextResponse.json(
        { error: "Couldn’t send verification email. Check your address and try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      email,
      cooldown_seconds: COOLDOWN_SECONDS,
      expires_in_minutes: CODE_TTL_MINUTES,
    });
  } catch (err) {
    console.error("POST /api/voter/request-code error:", err);
    return NextResponse.json(
      { error: "Unable to send verification code. Please try again." },
      { status: 500 }
    );
  }
}
