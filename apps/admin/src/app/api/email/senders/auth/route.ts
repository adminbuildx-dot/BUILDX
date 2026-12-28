import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import {
  loadProviderVault,
  loadSenderProfilesMap,
  verifyAndConsumeSubMailOtp,
  verifyUniversalMailPassword,
} from "@/lib/email-providers";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Authenticates / unlocks / adds a sub-mail account using EITHER:
 *  - 6-digit OTP sent to `adminbuildx@gmail.com` (`authMode: 'otp'`)
 *  - Universal master password (`authMode: 'password'`, no OTP required)
 * Returns the sender account + full historical inbound & outbound usage summary
 * (including any past catch-all emails received for that address before it was added).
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
      authMode?: "otp" | "password";
      otp?: string;
      password?: string;
      createIfMissing?: boolean;
    };

    const emailAddress = String(body.emailAddress ?? "")
      .trim()
      .toLowerCase();
    const displayName = String(body.displayName ?? "").trim();
    const authMode = body.authMode === "password" ? "password" : "otp";

    if (!EMAIL_RE.test(emailAddress)) {
      return NextResponse.json(
        { error: "Enter a valid sub-mail address (e.g. support@buildxsvce.me)." },
        { status: 400 },
      );
    }

    const vault = await loadProviderVault();
    if (authMode === "password") {
      const provided = String(body.password ?? "");
      if (!verifyUniversalMailPassword(provided, vault)) {
        return NextResponse.json({ error: "Invalid universal mail password." }, { status: 403 });
      }
    } else {
      const otpCheck = await verifyAndConsumeSubMailOtp(
        emailAddress,
        String(body.otp ?? ""),
        auth.user.id,
      );
      if (!otpCheck.ok) {
        return NextResponse.json({ error: otpCheck.error ?? "Invalid OTP." }, { status: 403 });
      }
    }

    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    let { data: sender } = await supabase
      .from("email_sender_identities")
      .select("id, email_address, display_name, is_system, is_enabled, owner_user_id, created_at")
      .ilike("email_address", emailAddress)
      .maybeSingle();

    let created = false;
    if (!sender && body.createIfMissing !== false) {
      const resolvedName =
        displayName.length >= 2
          ? displayName
          : `BuildX ${emailAddress
              .split("@")[0]
              .replace(/[._-]+/g, " ")
              .replace(/\b\w/g, (c) => c.toUpperCase())}`;

      const { data: inserted, error: insErr } = await supabase
        .from("email_sender_identities")
        .insert({
          display_name: resolvedName,
          email_address: emailAddress,
          is_enabled: true,
          is_system: false,
          owner_user_id: auth.user.id,
        })
        .select("id, email_address, display_name, is_system, is_enabled, owner_user_id, created_at")
        .single();

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 400 });
      }
      sender = inserted;
      created = true;
    }

    if (!sender) {
      return NextResponse.json({ error: "Sub-mail account not found." }, { status: 404 });
    }

    // Re-attach any historical catch-all emails that arrived for this address before creation!
    const { data: outboxRows } = await supabase
      .from("email_outbox")
      .select("id, to_email, status, payload, sent_at, created_at")
      .order("created_at", { ascending: false })
      .limit(400);

    let inboundCount = 0;
    let outboundCount = 0;
    let recoveredHistoryCount = 0;
    for (const row of outboxRows ?? []) {
      const p =
        row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
          ? (row.payload as Record<string, unknown>)
          : {};
      const mailbox = String(p.mailbox ?? row.to_email ?? "").toLowerCase();
      const fromEmail = String(p.fromEmail ?? "").toLowerCase();
      const isInbound =
        p.direction === "inbound" || p.folder === "inbox" || row.status === "received";

      if (isInbound && mailbox === emailAddress) {
        inboundCount += 1;
        if (p.isCatchAll) {
          recoveredHistoryCount += 1;
          await supabase
            .from("email_outbox")
            .update({
              sender_identity_id: sender.id,
              payload: {
                ...p,
                isCatchAll: false,
                matchedSubMail: emailAddress,
              } as unknown as never,
            })
            .eq("id", row.id);
        }
      } else if (!isInbound && fromEmail === emailAddress) {
        outboundCount += 1;
      }
    }

    const profiles = await loadSenderProfilesMap();
    const meta = profiles[emailAddress];

    return NextResponse.json({
      ok: true,
      created,
      authMethod: authMode,
      recoveredHistoryCount,
      historySummary: {
        inboundCount,
        outboundCount,
        totalCount: inboundCount + outboundCount,
      },
      sender: {
        id: sender.id,
        emailAddress: sender.email_address,
        displayName: sender.display_name,
        isSystem: sender.is_system,
        isEnabled: sender.is_enabled,
        avatarUrl: meta?.avatarUrl ?? null,
        createdAt: sender.created_at,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid sub-mail authentication payload." },
      { status: 400 },
    );
  }
}
