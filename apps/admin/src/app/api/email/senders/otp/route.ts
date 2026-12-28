import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import { createAndStoreSubMailOtp, loadProviderVault } from "@/lib/email-providers";
import { sendEmailWithProviderRouting } from "@/lib/email-transport";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Generates a 6-digit OTP for adding or signing into a sub-mail account and delivers it live
 * to the configured backup admin mailbox (`adminbuildx@gmail.com`).
 */
export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      emailAddress?: string;
      displayName?: string;
      purpose?: "add_mail" | "login_mail";
    };

    const emailAddress = String(body.emailAddress ?? "")
      .trim()
      .toLowerCase();
    const displayName = String(body.displayName ?? "").trim() || emailAddress.split("@")[0];
    const purpose = body.purpose === "login_mail" ? "login_mail" : "add_mail";

    if (!EMAIL_RE.test(emailAddress)) {
      return NextResponse.json(
        { error: "Enter a valid sub-mail address (e.g. events@buildxsvce.me)." },
        { status: 400 },
      );
    }

    const vault = await loadProviderVault();
    const { otp, expiresAt } = await createAndStoreSubMailOtp(emailAddress, purpose, auth.user.id);

    const actionLabel =
      purpose === "add_mail" ? "Add New BuildX Sub-Mail Account" : "Sub-Mail Account Login";

    const sendRes = await sendEmailWithProviderRouting(
      {
        fromName: "BuildX Mail Security",
        fromEmail: "noreply@buildxsvce.me",
        to: vault.backupEmail,
        subject: `[BuildX OTP] ${otp} — ${actionLabel} (${emailAddress})`,
        text: [
          `BuildX Mail Security Verification`,
          ``,
          `Action: ${actionLabel}`,
          `Sub-Mail Account: ${displayName} <${emailAddress}>`,
          `Requested By: ${auth.user.name} (${auth.user.email})`,
          ``,
          `Your 6-digit verification OTP is: ${otp}`,
          ``,
          `This code expires in 10 minutes (${expiresAt}).`,
          `If you did not request this action, ignore this email.`,
        ].join("\n"),
      },
      undefined,
      { skipBackupMirror: true },
    );

    if (!sendRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Could not deliver OTP to ${vault.backupEmail}: ${sendRes.error}`,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      sentTo: vault.backupEmail,
      providerUsed: sendRes.providerLabel,
      expiresAt,
      message: `6-digit OTP sent via ${sendRes.providerLabel} to ${vault.backupEmail}.`,
    });
  } catch {
    return NextResponse.json({ error: "Invalid OTP request." }, { status: 400 });
  }
}
