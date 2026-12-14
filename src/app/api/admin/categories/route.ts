import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const createCategorySchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(400).optional().default(""),
  sort_order: z.number().int().min(0).optional(),
  voter_eligibility: z.enum(["all", "non_freshman", "freshman"]).default("all"),
  nominee_pool: z.enum(["all", "freshman", "bigbrod"]).default("all"),
  is_active: z.boolean().optional().default(true),
});

const patchCategorySchema = z.union([
  z.object({
    reorder: z.array(
      z.object({
        id: z.string().uuid(),
        sort_order: z.number().int().min(0),
      })
    ),
  }),
  z.object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(140).optional(),
    description: z.string().trim().max(400).optional(),
    sort_order: z.number().int().min(0).optional(),
    voter_eligibility: z.enum(["all", "non_freshman", "freshman"]).optional(),
    nominee_pool: z.enum(["all", "freshman", "bigbrod"]).optional(),
    is_active: z.boolean().optional(),
  }),
]);

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ categories: data ?? [] });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid category data." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  let sortOrder = parsed.data.sort_order;
  if (sortOrder === undefined) {
    const { data: maxRow } = await supabase
      .from("categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = (maxRow?.sort_order ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from("categories")
    .insert({ ...parsed.data, sort_order: sortOrder })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ category: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const parsed = patchCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  if ("reorder" in parsed.data) {
    await Promise.all(
      parsed.data.reorder.map((item) =>
        supabase
          .from("categories")
          .update({ sort_order: item.sort_order })
          .eq("id", item.id)
      )
    );
    return NextResponse.json({ ok: true });
  }

  const { id, ...updates } = parsed.data;
  const { data, error } = await supabase
    .from("categories")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ category: data });
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const force = searchParams.get("force") === "true";
  if (!id) {
    return NextResponse.json({ error: "Missing category id." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!force) {
    const { count } = await supabase
      .from("votes")
      .select("*", { count: "exact", head: true })
      .eq("category_id", id);
    if ((count ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `This category already has ${count} recorded vote(s). Archive it instead to preserve historical results.`,
          has_votes: true,
          vote_count: count,
        },
        { status: 409 }
      );
    }
  }

  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
