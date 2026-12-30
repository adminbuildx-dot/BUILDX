import { NextResponse } from "next/server";
import { LAUNCH_STAGE_KEY, isOpen, isStageKey, readLaunchStage } from "@/lib/launch-stage";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ACCESS_KEY = "site_access";
const ORIGINS = ["https://www.buildxsvce.me", "https://buildxsvce.me"];
type Db = NonNullable<ReturnType<typeof createAdminSupabaseClient>>;

const reply = (body: object, status = 200, cache = "no-store") =>
  NextResponse.json(body, { status, headers: { "Cache-Control": cache } });

async function load(db: Db) {
  const { data, error } = await db
    .from("buildx_platform_settings")
    .select("setting_key, setting_value")
    .in("setting_key", [LAUNCH_STAGE_KEY, ACCESS_KEY]);
  if (error) throw new Error(error.message);
  const value = (key: string) => data.find((row) => row.setting_key === key)?.setting_value;
  return { stage: readLaunchStage(value(LAUNCH_STAGE_KEY)), access: value(ACCESS_KEY) };
}

/** What everyone at /launch sees. Shared for a few seconds, so a full hall costs one request. */
export async function GET() {
  const db = createAdminSupabaseClient();
  if (!db) return reply({ ok: false }, 503);
  try {
    const { stage, access } = await load(db);
    return reply(
      { ok: true, mode: stage.mode, open: isOpen(access) },
      200,
      "public, max-age=0, s-maxage=3",
    );
  } catch (error) {
    console.error("Launch state not loaded:", error instanceof Error ? error.message : error);
    return reply({ ok: false }, 503);
  }
}

/** Checks a stage link, or opens BuildX when the button on that stage is pressed. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (process.env.NODE_ENV === "production" && (!origin || !ORIGINS.includes(origin))) {
    return reply({ ok: false }, 403);
  }
  const raw = await request.text();
  if (raw.length > 500) return reply({ ok: false }, 413);
  let body: { key?: unknown; launch?: unknown };
  try {
    body = Object(JSON.parse(raw)) as typeof body;
  } catch {
    return reply({ ok: false }, 400);
  }

  const db = createAdminSupabaseClient();
  if (!db) return reply({ ok: false }, 503);
  try {
    const { stage, access } = await load(db);
    const allowed = isStageKey(stage, body.key);
    if (body.launch !== true) return reply({ ok: allowed }, allowed ? 200 : 403);
    // A second press after a lost reply must not look like a failure.
    if (isOpen(access)) return reply({ ok: true });
    if (!allowed || stage.mode !== "live") return reply({ ok: false }, 403);
    if (!access || typeof access !== "object") throw new Error("Launch Controls are not saved yet");

    const now = new Date().toISOString();
    const { error } = await db
      .from("buildx_platform_settings")
      .update({
        setting_value: { ...access, portalOpen: true, signupsOpen: true, autoOpen: false },
        updated_at: now,
      })
      .eq("setting_key", ACCESS_KEY);
    if (error) throw new Error(error.message);

    // The link has done its job. If the portal is closed again, it cannot reopen it.
    await db
      .from("buildx_platform_settings")
      .update({
        setting_value: { mode: "off", keyHash: "", createdBy: stage.createdBy },
        updated_at: now,
      })
      .eq("setting_key", LAUNCH_STAGE_KEY);
    await db.from("buildx_audit_logs").insert({
      actor_id: stage.createdBy,
      action: "Settings Updated",
      entity_table: "buildx_platform_settings",
      metadata: { summary: "Student portal opened from the public launch screen." },
    });
    return reply({ ok: true });
  } catch (error) {
    console.error("Launch failed:", error instanceof Error ? error.message : error);
    return reply({ ok: false }, 500);
  }
}
