import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAuth } from "@/lib/api-guard";
import { readAssistant, readContent } from "@/lib/site-content";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const db = () => createSupabaseAdminClient() as unknown as SupabaseClient;
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

async function load() {
  const [stored, usage] = await Promise.all([
    db().rpc("buildx_site_content"),
    db().from("buildx_assistant_usage").select("subject, used").eq("period", today()).limit(10_000),
  ]);
  if (stored.error) throw new Error(stored.error.message);
  const data = stored.data as { content?: unknown; assistant?: unknown };
  const rows = (usage.data ?? []) as { subject: string; used: number }[];
  const students = rows.filter((row) => row.subject.startsWith("student:"));
  return {
    content: readContent(data.content),
    assistant: readAssistant(data.assistant),
    usage: {
      guests: rows.find((row) => row.subject === "guests")?.used ?? 0,
      studentQuestions: students.reduce((sum, row) => sum + row.used, 0),
      students: students.filter((row) => row.used > 0).length,
    },
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  try {
    return NextResponse.json(await load());
  } catch {
    return NextResponse.json({ error: "The page content could not be loaded." }, { status: 500 });
  }
}

/** Saves the landing page, the assistant settings, or both. Everything is cleaned first. */
export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  const raw = await req.text();
  if (raw.length > 200_000) {
    return NextResponse.json({ error: "That is too much text." }, { status: 413 });
  }
  let body: { content?: unknown; assistant?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return NextResponse.json({ error: "The changes could not be read." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const rows = [
    ...(body.content
      ? [
          {
            setting_key: "site_content",
            setting_value: readContent(body.content),
            description: "Public landing page text",
          },
        ]
      : []),
    ...(body.assistant
      ? [
          {
            setting_key: "assistant",
            setting_value: readAssistant(body.assistant),
            description: "Chat assistant rules and wording",
          },
        ]
      : []),
  ].map((row) => ({ ...row, updated_by: auth.user.id, updated_at: now }));
  if (rows.length === 0) {
    return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  }
  const { error } = await db()
    .from("buildx_platform_settings")
    .upsert(rows, { onConflict: "setting_key" });
  if (error) {
    return NextResponse.json({ error: "The changes could not be saved." }, { status: 500 });
  }
  await db()
    .from("buildx_audit_logs")
    .insert({
      actor_id: auth.user.id,
      action: "Settings Updated",
      entity_table: "buildx_platform_settings",
      metadata: {
        summary: body.content ? "Updated the landing page." : "Updated the chat assistant.",
      },
    });
  return NextResponse.json(await load());
}
