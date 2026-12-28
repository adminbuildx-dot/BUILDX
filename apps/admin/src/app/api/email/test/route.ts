import { NextRequest, NextResponse } from "next/server";
import { validateSmtpSettingsInput } from "@/lib/analytics";
import { requireAuth } from "@/lib/api-guard";
import { testSmtpConnection } from "@/lib/email-transport";
import { getPublicBuildXState } from "@/lib/server-store";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      smtpHost?: string;
      port?: number;
      senderName?: string;
      senderEmail?: string;
      targetEmail?: string;
      provider?: "resend" | "mai" | "brave";
    };

    const state = await getPublicBuildXState(auth.user);
    const config = {
      smtpHost: String(body.smtpHost ?? state.settings.email.smtpHost ?? "api.resend.com").trim(),
      port: Number(body.port ?? state.settings.email.port ?? 443),
      senderName: String(body.senderName ?? state.settings.email.senderName).trim(),
      senderEmail: String(body.senderEmail ?? state.settings.email.senderEmail).trim(),
    };

    const validation = validateSmtpSettingsInput(config);
    if (!validation.valid) {
      return NextResponse.json({ errors: validation.errors }, { status: 400 });
    }

    const recipient = String(body.targetEmail ?? "").trim() || state.settings.general.supportEmail;
    const res = await testSmtpConnection(config, recipient, body.provider);
    return NextResponse.json(res);
  } catch {
    return NextResponse.json({ error: "Invalid SMTP test payload." }, { status: 400 });
  }
}
