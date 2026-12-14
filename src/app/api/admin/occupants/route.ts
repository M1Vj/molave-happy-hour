import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const singleOccupantSchema = z.object({
  full_name: z.string().trim().min(1).max(120),
  nickname: z.string().trim().max(60).nullable().optional(),
  room_no: z.string().trim().min(1).max(32),
  role: z.enum(["freshman", "bigbrod"]).default("freshman"),
  photo_url: z.string().url().nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

const postOccupantSchema = z.union([
  z.object({
    bulk: z.array(singleOccupantSchema).min(1).max(120),
  }),
  singleOccupantSchema,
]);

const patchOccupantSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(1).max(120).optional(),
  nickname: z.string().trim().max(60).nullable().optional(),
  room_no: z.string().trim().min(1).max(32).optional(),
  role: z.enum(["freshman", "bigbrod"]).optional(),
  photo_url: z.string().url().nullable().optional(),
  is_active: z.boolean().optional(),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("occupants")
    .select("*")
    .order("room_no", { ascending: true })
    .order("full_name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ occupants: data ?? [] });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = postOccupantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid occupant data." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  if ("bulk" in parsed.data) {
    const { data, error } = await supabase
      .from("occupants")
      .insert(parsed.data.bulk)
      .select("*");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ occupants: data ?? [] }, { status: 201 });
  }

  const { data, error } = await supabase
    .from("occupants")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ occupant: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = patchOccupantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("occupants")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ occupant: data });
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const all = searchParams.get("all");
  const force = searchParams.get("force") === "true";

  const supabase = getSupabaseAdmin();
  if (all === "true") {
    const { error } = await supabase
      .from("occupants")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: "Missing occupant id." }, { status: 400 });
  }

  if (!force) {
    const { count } = await supabase
      .from("votes")
      .select("*", { count: "exact", head: true })
      .eq("occupant_id", id);
    if ((count ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `This occupant already has ${count} recorded vote(s). Archive them instead to preserve historical results.`,
          has_votes: true,
          vote_count: count,
        },
        { status: 409 }
      );
    }
  }

  const { error } = await supabase.from("occupants").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
