import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import {
  BACKUP_MAILBOX_EMAIL,
  loadProviderVault,
  loadSenderProfilesMap,
  verifyAndConsumeSubMailOtp,
  verifyUniversalMailPassword,
} from "@/lib/email-providers";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(req: NextRequest) {
  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  const [{ data: senderRows, error }, { data: outboxRows }, profilesMap, vault] = await Promise.all(
    [
      supabase
        .from("email_sender_identities")
        .select("id, email_address, display_name, is_system, is_enabled, owner_user_id, created_at")
        .order("is_system", { ascending: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("email_outbox")
        .select("id, sender_identity_id, to_email, status, payload, sent_at, created_at")
        .order("created_at", { ascending: false })
        .limit(500),
      loadSenderProfilesMap(),
      loadProviderVault(),
    ],
  );

  if (error) {
    return NextResponse.json({ senders: [], error: error.message }, { status: 500 });
  }

  const statsByEmail = new Map<
    string,
    {
      inboundCount: number;
      outboundCount: number;
      unreadCount: number;
      lastActivityAt: string | null;
    }
  >();
  let catchAllCount = 0;

  for (const row of outboxRows ?? []) {
    const p =
      row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {};
    const isInbound =
      p.direction === "inbound" ||
      p.folder === "inbox" ||
      (row.status ?? "").toLowerCase() === "received";
    const ts = row.sent_at ?? row.created_at;

    if (p.isCatchAll) {
      catchAllCount += 1;
    }

    const emailKey = isInbound
      ? String(p.mailbox ?? row.to_email ?? "").toLowerCase()
      : String(p.fromEmail ?? "").toLowerCase();

    if (!emailKey) continue;
    const current = statsByEmail.get(emailKey) ?? {
      inboundCount: 0,
      outboundCount: 0,
      unreadCount: 0,
      lastActivityAt: null,
    };
    if (isInbound) {
      current.inboundCount += 1;
      if (p.read === false) current.unreadCount += 1;
    } else if ((row.status ?? "").toLowerCase() !== "draft") {
      current.outboundCount += 1;
    }
    if (!current.lastActivityAt || ts > current.lastActivityAt) {
      current.lastActivityAt = ts;
    }
    statsByEmail.set(emailKey, current);
  }

  return NextResponse.json({
    backupEmail: vault.backupEmail || BACKUP_MAILBOX_EMAIL,
    catchAllCount,
    senders: (senderRows ?? []).map((row) => {
      const key = row.email_address.toLowerCase();
      const meta = profilesMap[key];
      const stats = statsByEmail.get(key) ?? {
        inboundCount: 0,
        outboundCount: 0,
        unreadCount: 0,
        lastActivityAt: null,
      };
      return {
        id: row.id,
        emailAddress: row.email_address,
        displayName: row.display_name,
        isSystem: row.is_system,
        isEnabled: row.is_enabled,
        ownerUserId: row.owner_user_id,
        avatarUrl: meta?.avatarUrl ?? null,
        inboundCount: stats.inboundCount,
        outboundCount: stats.outboundCount,
        unreadCount: stats.unreadCount,
        totalHistoryCount: stats.inboundCount + stats.outboundCount,
        lastActivityAt: stats.lastActivityAt,
        createdAt: row.created_at,
      };
    }),
  });
}

export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      displayName?: string;
      emailAddress?: string;
      isEnabled?: boolean;
      authMode?: "otp" | "password";
      otp?: string;
      password?: string;
    };

    const displayName = String(body.displayName ?? "").trim();
    const emailAddress = String(body.emailAddress ?? "")
      .trim()
      .toLowerCase();
    const isEnabled = body.isEnabled !== false;

    if (displayName.length < 2) {
      return NextResponse.json(
        { error: "Display name must be at least 2 characters." },
        { status: 400 },
      );
    }
    if (!EMAIL_RE.test(emailAddress)) {
      return NextResponse.json(
        { error: "Enter a valid sub-mail email address (e.g. events@buildxsvce.me)." },
        { status: 400 },
      );
    }

    const vault = await loadProviderVault();
    if (body.authMode === "password") {
      if (!verifyUniversalMailPassword(String(body.password ?? ""), vault)) {
        return NextResponse.json({ error: "Invalid universal mail password." }, { status: 403 });
      }
    } else if (body.authMode === "otp" || body.otp) {
      const check = await verifyAndConsumeSubMailOtp(
        emailAddress,
        String(body.otp ?? ""),
        auth.user.id,
      );
      if (!check.ok) {
        return NextResponse.json({ error: check.error ?? "Invalid OTP." }, { status: 403 });
      }
    } else {
      return NextResponse.json(
        {
          error: `Verify with an OTP sent to ${vault.backupEmail} or enter the universal password to add a new sub-mail.`,
        },
        { status: 403 },
      );
    }

    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    const { data, error } = await supabase
      .from("email_sender_identities")
      .insert({
        display_name: displayName,
        email_address: emailAddress,
        is_enabled: isEnabled,
        is_system: false,
        owner_user_id: auth.user.id,
      })
      .select("id, email_address, display_name, is_system, is_enabled, owner_user_id, created_at")
      .single();

    if (error) {
      const msg =
        error.code === "23505" ? `Sub-mail ${emailAddress} already exists.` : error.message;
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    return NextResponse.json(
      {
        sender: {
          id: data.id,
          emailAddress: data.email_address,
          displayName: data.display_name,
          isSystem: data.is_system,
          isEnabled: data.is_enabled,
          ownerUserId: data.owner_user_id,
          avatarUrl: null,
          inboundCount: 0,
          outboundCount: 0,
          unreadCount: 0,
          totalHistoryCount: 0,
          lastActivityAt: null,
          createdAt: data.created_at,
        },
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: "Invalid sub-mail payload." }, { status: 400 });
  }
}
