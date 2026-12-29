import { NextResponse } from "next/server";
import {
  askAssistant,
  loadAssistantSettings,
  returnQuestion,
  takeQuestion,
  today,
  type ChatTurn,
} from "@/lib/assistant-server";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const refuse = (status: number, error: string) =>
  NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

/** The student portal's assistant. Each student has a daily limit set in the admin console. */
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
  if (!auth.user) return refuse(401, "Sign in to use the assistant.");

  const raw = await request.text();
  if (raw.length > 40_000) return refuse(413, "Please start a new conversation.");
  let body: { message?: unknown; history?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return refuse(400, "The question could not be read.");
  }
  const question = typeof body.message === "string" ? body.message.trim() : "";
  if (!question) return refuse(400, "Please type a question.");
  if (question.length > 2_000) return refuse(400, "Please keep questions under 2,000 characters.");
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter(
      (turn): turn is ChatTurn =>
        (turn?.role === "user" || turn?.role === "assistant") && typeof turn.content === "string",
    )
    .slice(-10)
    .map(({ role, content }) => ({ role, content: content.slice(0, 4_000) }));

  const admin = createAdminSupabaseClient();
  if (!admin) return refuse(503, "The assistant is unavailable right now.");
  const settings = await loadAssistantSettings(admin);
  if (!settings.studentsEnabled) return refuse(403, "The assistant is switched off right now.");

  const subject = `student:${auth.user.id}`;
  const day = today();
  const remaining = await takeQuestion(admin, subject, day, settings.studentDailyLimit);
  if (remaining < 0) return refuse(429, settings.studentLimitMessage);

  const reply = await askAssistant(question, history, "BuildX student portal");
  if (!reply) {
    await returnQuestion(admin, subject, day);
    return refuse(502, "No answer came back. Please try again; this one did not count.");
  }
  return NextResponse.json(
    { ok: true, reply, remaining },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** What the chat window shows: its name, greeting and suggested questions. */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
  const admin = createAdminSupabaseClient();
  if (!auth.user || !admin) return refuse(401, "Sign in to use the assistant.");
  const { studentsEnabled, name, welcome, studentSuggestions } = await loadAssistantSettings(admin);
  return NextResponse.json({
    enabled: studentsEnabled,
    name,
    welcome,
    suggestions: studentSuggestions,
  });
}
