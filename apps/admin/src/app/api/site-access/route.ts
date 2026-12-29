import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAuth } from "@/lib/api-guard";
import { SITE_ACCESS_KEY, readSiteAccess, validateSiteAccess } from "@/lib/site-access";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const db = () => createSupabaseAdminClient() as unknown as SupabaseClient;
const portalUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.buildxsvce.me").replace(/\/$/, "");

async function load() {
  const { data, error } = await db()
    .from("buildx_platform_settings")
    .select("setting_value, updated_at")
    .eq("setting_key", SITE_ACCESS_KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return { settings: readSiteAccess(data?.setting_value), updatedAt: data?.updated_at ?? null };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  try {
    return NextResponse.json({ ...(await load()), portalUrl: portalUrl() });
  } catch {
    return NextResponse.json({ error: "Launch controls could not be loaded." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;

  let body: { settings?: Record<string, unknown>; newPreviewLink?: boolean };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "The settings could not be read." }, { status: 400 });
  }

  try {
    const before = (await load()).settings;
    const previewKey =
      body.newPreviewLink || !before.previewKey
        ? randomBytes(16).toString("hex")
        : before.previewKey;
    const { settings, errors } = body.settings
      ? validateSiteAccess(body.settings, previewKey)
      : { settings: { ...before, previewKey }, errors: {} };
    if (Object.keys(errors).length > 0) {
      return NextResponse.json(
        { error: "Please check the marked fields.", errors },
        { status: 400 },
      );
    }

    const updatedAt = new Date().toISOString();
    const { error } = await db().from("buildx_platform_settings").upsert(
      {
        setting_key: SITE_ACCESS_KEY,
        setting_value: settings,
        description: "Student portal switches and holding page",
        updated_by: auth.user.id,
        updated_at: updatedAt,
      },
      { onConflict: "setting_key" },
    );
    if (error) throw new Error(error.message);

    const changes = (
      [
        ["portalOpen", "Student portal"],
        ["signupsOpen", "Sign-ups"],
        ["emailSignupsOpen", "Sign-up by email"],
        ["uploadsOpen", "Project submissions"],
        ["applicationsOpen", "Team applications"],
      ] as const
    )
      .filter(([key]) => before[key] !== settings[key])
      .map(([key, label]) => `${label} ${settings[key] ? "opened" : "closed"}`);
    await db()
      .from("buildx_audit_logs")
      .insert({
        actor_id: auth.user.id,
        action: "Settings Updated",
        entity_table: "buildx_platform_settings",
        metadata: {
          summary: changes.length
            ? `${changes.join(", ")}.`
            : body.newPreviewLink
              ? "Replaced the portal preview link."
              : "Updated the holding page.",
        },
      });
    return NextResponse.json({ settings, updatedAt, portalUrl: portalUrl() });
  } catch (err) {
    console.error("Launch controls not saved:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Launch controls could not be saved." }, { status: 500 });
  }
}
