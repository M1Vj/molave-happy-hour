import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();

    const [settingsRes, categoriesRes, occupantsRes] = await Promise.all([
      supabase.from("survey_settings").select("*").eq("id", 1).single(),
      supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("occupants")
        .select("*")
        .eq("is_active", true)
        .order("room_no", { ascending: true })
        .order("full_name", { ascending: true }),
    ]);

    if (settingsRes.error) throw settingsRes.error;
    if (categoriesRes.error) throw categoriesRes.error;
    if (occupantsRes.error) throw occupantsRes.error;

    return NextResponse.json({
      settings: settingsRes.data,
      categories: categoriesRes.data ?? [],
      occupants: occupantsRes.data ?? [],
    });
  } catch (err) {
    console.error("GET /api/survey error:", err);
    return NextResponse.json(
      { error: "Failed to load survey data." },
      { status: 500 }
    );
  }
}
