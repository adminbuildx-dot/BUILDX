import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import { saveSenderProfileMeta } from "@/lib/email-providers";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Uploads and saves a custom profile avatar photo for any sub-mail identity.
 */
export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const form = await req.formData();
    const emailAddress = String(form.get("emailAddress") ?? "")
      .trim()
      .toLowerCase();
    const file = form.get("file");

    if (!emailAddress || !emailAddress.includes("@")) {
      return NextResponse.json({ error: "Valid emailAddress is required." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required." }, { status: 400 });
    }
    if (!ALLOWED_MIMES.has(file.type)) {
      return NextResponse.json(
        { error: "Only PNG, JPEG, and WebP images are supported." },
        { status: 400 },
      );
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Profile image must be 2 MB or smaller." },
        { status: 400 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const safeSlug = emailAddress.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    const storagePath = `mail-avatars/${safeSlug}-${Date.now()}.${ext}`;

    let avatarUrl = "";
    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());

    try {
      const { error: uploadErr } = await supabase.storage
        .from("buildx-media")
        .upload(storagePath, bytes, { contentType: file.type, upsert: true });
      if (!uploadErr) {
        const { data: pub } = supabase.storage.from("buildx-media").getPublicUrl(storagePath);
        if (pub?.publicUrl) {
          avatarUrl = pub.publicUrl;
        }
      }
    } catch {
      // Fallback to data URI below if storage bucket is unavailable
    }

    if (!avatarUrl) {
      avatarUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
    }

    await saveSenderProfileMeta(emailAddress, { avatarUrl }, auth.user.id);

    return NextResponse.json({ ok: true, emailAddress, avatarUrl });
  } catch {
    return NextResponse.json({ error: "Failed to upload profile photo." }, { status: 400 });
  }
}
