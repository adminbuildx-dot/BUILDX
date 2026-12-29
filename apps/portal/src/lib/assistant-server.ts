import type { SupabaseClient } from "@supabase/supabase-js";
import { extractAiReplyText, resolveAiCandidateUrls } from "@/lib/ai-assistant";
import { readAssistant, type AssistantSettings } from "@/lib/site-content";

export type ChatTurn = { role: "user" | "assistant"; content: string };

export async function loadAssistantSettings(admin: SupabaseClient): Promise<AssistantSettings> {
  const { data } = await admin
    .from("buildx_platform_settings")
    .select("setting_value")
    .eq("setting_key", "assistant")
    .maybeSingle();
  return readAssistant(data?.setting_value);
}

/** Uses one question. Returns how many are left, or -1 when the limit is reached. */
export async function takeQuestion(
  admin: SupabaseClient,
  subject: string,
  period: string,
  limit: number,
): Promise<number> {
  const { data, error } = await admin.rpc("buildx_assistant_take", {
    p_subject: subject,
    p_period: period,
    p_limit: limit,
  });
  if (error) throw new Error(error.message);
  return Number(data);
}

/** Gives the question back when no answer could be produced. */
export async function returnQuestion(admin: SupabaseClient, subject: string, period: string) {
  const { data } = await admin
    .from("buildx_assistant_usage")
    .select("used")
    .eq("subject", subject)
    .eq("period", period)
    .maybeSingle();
  if (data && data.used > 0) {
    await admin
      .from("buildx_assistant_usage")
      .update({ used: data.used - 1 })
      .eq("subject", subject)
      .eq("period", period)
      .eq("used", data.used);
  }
}

/** Today's date in India, when daily limits start again. */
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export async function askAssistant(
  question: string,
  history: ChatTurn[],
  platform: string,
): Promise<string | null> {
  const body = JSON.stringify({
    question,
    message: question,
    prompt: question,
    query: question,
    history,
    context: { platform },
  });
  for (const url of resolveAiCandidateUrls(process.env.BUILDX_AI_API_URL)) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json, text/plain" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      });
      const raw = await response.text();
      if (!response.ok) continue;
      let parsed: unknown = raw;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // A plain-text answer is fine too.
      }
      const reply = extractAiReplyText(parsed);
      if (reply) return reply.slice(0, 6_000);
    } catch (error) {
      console.error("Assistant did not answer:", error instanceof Error ? error.message : error);
    }
  }
  return null;
}
