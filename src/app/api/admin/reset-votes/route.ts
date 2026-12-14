import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const resetSchema = z.object({
  confirm: z.literal("RESET"),
});

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Type RESET to confirm clearing all responses.' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: settings, error: settingsErr } = await supabase
    .from("survey_settings")
    .select("is_open")
    .eq("id", 1)
    .single();
  if (settingsErr || !settings) {
    return NextResponse.json({ error: "Could not read survey settings." }, { status: 500 });
  }
  if (settings.is_open) {
    return NextResponse.json(
      { error: "Close voting first before resetting responses." },
      { status: 409 }
    );
  }

  const { error: delErr } = await supabase
    .from("submissions")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  await supabase
    .from("email_verifications")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");

  // Rotate run_id so any cached drafts on voter devices cleanly invalidate
  const newRunId = crypto.randomUUID();
  const { data: updatedSettings, error: updErr } = await supabase
    .from("survey_settings")
    .update({ run_id: newRunId, is_open: false })
    .eq("id", 1)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, settings: updatedSettings });
}
