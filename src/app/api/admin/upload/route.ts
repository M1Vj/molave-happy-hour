import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_BYTES = 5 * 1024 * 1024;

function extFromMime(mime: string): string {
  switch (mime) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/avif":
      return "avif";
    default:
      return "jpg";
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const occupantId = formData.get("occupant_id")?.toString() || null;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, or AVIF images are allowed." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const ext = extFromMime(file.type);
    const safePrefix = occupantId
      ? occupantId.replace(/[^a-zA-Z0-9-]/g, "")
      : `photo-${Date.now()}`;
    const objectPath = `${safePrefix}-${Date.now()}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from("occupant-photos")
      .upload(objectPath, arrayBuffer, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: true,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: pub } = supabase.storage
      .from("occupant-photos")
      .getPublicUrl(objectPath);

    if (occupantId) {
      const { error: updateErr } = await supabase
        .from("occupants")
        .update({ photo_url: pub.publicUrl })
        .eq("id", occupantId);
      if (updateErr) throw updateErr;
    }

    return NextResponse.json({
      photo_url: pub.publicUrl,
      occupant_id: occupantId,
    });
  } catch (err) {
    console.error("POST /api/admin/upload error:", err);
    return NextResponse.json({ error: "Failed to upload photo." }, { status: 500 });
  }
}
