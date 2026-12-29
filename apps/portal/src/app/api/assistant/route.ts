import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  askAssistant,
  loadAssistantSettings,
  returnQuestion,
  takeQuestion,
  today,
} from "@/lib/assistant-server";
import { fingerprint, isDeviceId } from "@/lib/join-identity";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const VISITOR_COOKIE = "buildx-visitor";
/** A visitor's questions are counted in total, not per day, so they all share one period. */
const ALL_TIME = "2000-01-01";
const EVERYONE = "guests";
const ORIGINS = ["https://www.buildxsvce.me", "https://buildxsvce.me"];

const refuse = (status: number, error: string) =>
  NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

/** The public site's assistant, for visitors without an account. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (process.env.NODE_ENV === "production" && (!origin || !ORIGINS.includes(origin))) {
    return refuse(403, "The assistant can only be used on the BuildX site.");
  }
  const raw = await request.text();
  if (raw.length > 4_000) return refuse(413, "Please ask a shorter question.");
  let question = "";
  try {
    question = String((JSON.parse(raw) as { message?: unknown }).message ?? "").trim();
  } catch {
    return refuse(400, "The question could not be read.");
  }
  if (!question) return refuse(400, "Please type a question.");
  if (question.length > 500) return refuse(400, "Please ask a shorter question.");

  const admin = createAdminSupabaseClient();
  if (!admin) return refuse(503, "The assistant is unavailable right now.");
  const settings = await loadAssistantSettings(admin);
  if (!settings.guestsEnabled) return refuse(403, "The assistant is switched off right now.");

  const jar = await cookies();
  const known = jar.get(VISITOR_COOKIE)?.value;
  const visitor = isDeviceId(known) ? known : randomUUID();
  const subject = `guest:${fingerprint("device", visitor)}`;
  const day = today();
  const respond = (response: NextResponse) => {
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(VISITOR_COOKIE, visitor, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  };

  const remaining = await takeQuestion(admin, subject, ALL_TIME, settings.guestLimit);
  if (remaining < 0) return respond(refuse(429, settings.guestLimitMessage));
  if ((await takeQuestion(admin, EVERYONE, day, settings.guestDailyTotal)) < 0) {
    await returnQuestion(admin, subject, ALL_TIME);
    return respond(refuse(503, "The assistant is resting. Please try again tomorrow."));
  }

  const reply = await askAssistant(question, [], "BuildX public site");
  if (!reply) {
    await Promise.all([
      returnQuestion(admin, subject, ALL_TIME),
      returnQuestion(admin, EVERYONE, day),
    ]);
    return respond(refuse(502, "No answer came back. Please try again; this one did not count."));
  }
  return respond(NextResponse.json({ ok: true, reply, remaining }));
}
