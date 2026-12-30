import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAuth } from "@/lib/api-guard";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const KEY = "launch_stage";
const MODES = ["off", "rehearsal", "live"] as const;
type Mode = (typeof MODES)[number];
type Saved = { mode: Mode; keyHash: string; createdBy: string | null };
const db = () => createSupabaseAdminClient() as unknown as SupabaseClient;
const site =
  process.env.NODE_ENV === "production" ? "https://www.buildxsvce.me" : "http://localhost:3000";

async function load(): Promise<Saved> {
  const { data, error } = await db()
    .from("buildx_platform_settings")
    .select("setting_value")
    .eq("setting_key", KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const saved = (data?.setting_value ?? {}) as Partial<Saved>;
  return {
    mode: MODES.includes(saved.mode as Mode) ? (saved.mode as Mode) : "off",
    keyHash: saved.keyHash ?? "",
    createdBy: saved.createdBy ?? null,
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  try {
    return NextResponse.json({ mode: (await load()).mode, url: `${site}/launch` });
  } catch {
    return NextResponse.json({ error: "The launch screen could not be loaded." }, { status: 500 });
  }
}

/** Changes the mode, or makes a new stage link. Only the newest link works. */
export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  const body = (await req.json().catch(() => null)) as { mode?: Mode; newLink?: boolean } | null;
  if (!body || (body.mode !== undefined && !MODES.includes(body.mode))) {
    return NextResponse.json({ error: "Choose off, rehearsal or live." }, { status: 400 });
  }
  try {
    const before = await load();
    const mode = body.mode ?? before.mode;
    const secret = body.newLink && mode !== "off" ? randomBytes(16).toString("hex") : "";
    const next: Saved = {
      mode,
      keyHash: secret ? createHash("sha256").update(secret).digest("hex") : before.keyHash,
      createdBy: auth.user.id,
    };
    const { error } = await db().from("buildx_platform_settings").upsert(
      {
        setting_key: KEY,
        setting_value: next,
        description: "Public launch screen",
        updated_by: auth.user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" },
    );
    if (error) throw new Error(error.message);
    await db()
      .from("buildx_audit_logs")
      .insert({
        actor_id: auth.user.id,
        action: "Settings Updated",
        entity_table: "buildx_platform_settings",
        metadata: {
          summary: secret ? "Made a new stage link." : `Public launch screen set to ${mode}.`,
        },
      });
    return NextResponse.json({
      mode,
      url: `${site}/launch`,
      // After the #, so it is never sent to a server or written in a log.
      link: secret ? `${site}/launch#${secret}` : undefined,
    });
  } catch (err) {
    console.error("Launch screen not saved:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The launch screen could not be saved." }, { status: 500 });
  }
}
