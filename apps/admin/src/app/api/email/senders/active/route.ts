import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      senderName?: string;
      senderEmail?: string;
    };
    const senderName = String(body.senderName ?? "").trim();
    const senderEmail = String(body.senderEmail ?? "")
      .trim()
      .toLowerCase();

    if (!senderName || !EMAIL_RE.test(senderEmail)) {
      return NextResponse.json(
        { error: "Valid senderName and senderEmail required." },
        { status: 400 },
      );
    }

    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    const { data: existing } = await supabase
      .from("buildx_platform_settings")
      .select("setting_value")
      .eq("setting_key", "email")
      .maybeSingle();

    const prevObj =
      existing?.setting_value &&
      typeof existing.setting_value === "object" &&
      !Array.isArray(existing.setting_value)
        ? (existing.setting_value as Record<string, unknown>)
        : {};

    const nextValue = {
      smtpHost:
        typeof prevObj.smtpHost === "string" && prevObj.smtpHost
          ? prevObj.smtpHost
          : "smtp.resend.com",
      port: typeof prevObj.port === "number" && prevObj.port > 0 ? prevObj.port : 587,
      senderName,
      senderEmail,
    };

    const { error } = await supabase.from("buildx_platform_settings").upsert(
      {
        setting_key: "email",
        setting_value: nextValue,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" },
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, senderName, senderEmail });
  } catch {
    return NextResponse.json({ error: "Invalid active sender payload." }, { status: 400 });
  }
}
