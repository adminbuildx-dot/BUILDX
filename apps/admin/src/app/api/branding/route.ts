import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { putObject } from "@buildx/storage";
import { requireAuth } from "@/lib/api-guard";
import { brandImageUrl, mergeBranding, validateBranding } from "@/lib/branding";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_BYTES = 1024 * 1024;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const db = () => createSupabaseAdminClient() as unknown as SupabaseClient;

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  const { data, error } = await db().rpc("buildx_branding");
  if (error) return NextResponse.json({ error: "Logos could not be loaded." }, { status: 500 });
  return NextResponse.json({ branding: mergeBranding(data) });
}

/** Stores one logo. The page converts every file to PNG first, so nothing else is accepted. */
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return NextResponse.json({ error: "The logo must be under 1 MB." }, { status: 413 });
  }
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) {
    return NextResponse.json({ error: "The logo must be under 1 MB." }, { status: 413 });
  }
  if (!PNG.every((byte, index) => bytes[index] === byte)) {
    return NextResponse.json({ error: "The logo could not be read." }, { status: 400 });
  }
  try {
    const key = `brand/${randomUUID()}.png`;
    await putObject("public", key, bytes, "image/png");
    return NextResponse.json({ url: brandImageUrl(key) }, { status: 201 });
  } catch (err) {
    console.error("Logo not stored:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The logo could not be stored." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  const result = validateBranding(await req.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  const { error } = await db().from("buildx_platform_settings").upsert(
    {
      setting_key: "branding",
      setting_value: result.branding,
      description: "Logos and partner logos",
      updated_by: auth.user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  );
  if (error) return NextResponse.json({ error: "Logos could not be saved." }, { status: 500 });
  await db()
    .from("buildx_audit_logs")
    .insert({
      actor_id: auth.user.id,
      action: "Settings Updated",
      entity_table: "buildx_platform_settings",
      metadata: { summary: "Updated the logos and partner logos." },
    });
  return NextResponse.json({ branding: result.branding });
}
