import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { requireStaffAuth } from "@/lib/api-guard";
import { BACKUP_MAILBOX_EMAIL } from "@/lib/email-providers";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export const dynamic = "force-dynamic";

function verifyHmacSignature(secret: string, rawBody: string, headerValue: string | null): boolean {
  if (!secret || !headerValue) return false;
  const provided = headerValue.trim().replace(/^sha256=/i, "");
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(provided, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function detectMailPlatform(email: string): string {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  if (domain === "gmail.com" || domain === "googlemail.com") return "gmail";
  if (domain === "outlook.com" || domain === "hotmail.com" || domain === "live.com")
    return "outlook";
  if (domain.includes("yahoo.")) return "yahoo";
  if (domain === "icloud.com" || domain === "me.com") return "icloud";
  if (domain === "svce.edu.in" || domain === "svce.ac.in") return "svce";
  if (domain.endsWith("buildxsvce.me")) return "buildx";
  return "custom";
}

interface InboundEmailPayload {
  from?: string | { address?: string; name?: string };
  fromEmail?: string;
  fromName?: string;
  to?: string | string[] | { address?: string };
  toEmail?: string;
  subject?: string;
  text?: string;
  bodyText?: string;
  html?: string;
  bodyHtml?: string;
  receivedAt?: string;
  messageId?: string;
  inReplyTo?: string;
  rawKey?: string;
  spamScore?: number | null;
  backupForwardedTo?: string | null;
  attachments?: Array<{
    filename?: string;
    name?: string;
    contentType?: string;
    mimeType?: string;
    size?: number;
    key?: string;
  }>;
}

function extractAddress(value: unknown): { email: string; name: string } {
  if (!value) return { email: "", name: "" };
  if (typeof value === "string") {
    const match = value.match(/^(.*?)\s*<([^>]+)>$/);
    if (match) {
      return { name: match[1].replace(/^"|"$/g, "").trim(), email: match[2].trim().toLowerCase() };
    }
    return { name: "", email: value.trim().toLowerCase() };
  }
  if (Array.isArray(value) && value.length > 0) {
    return extractAddress(value[0]);
  }
  if (typeof value === "object") {
    const obj = value as { address?: string; email?: string; name?: string };
    return {
      email: String(obj.address ?? obj.email ?? "")
        .trim()
        .toLowerCase(),
      name: String(obj.name ?? "").trim(),
    };
  }
  return { email: "", name: "" };
}

/**
 * Live Cloudflare Inbound Email Webhook (+ Admin Simulation support).
 * Stores inbound mail for any *@buildxsvce.me address in Supabase `email_outbox` + `email_threads`.
 * - Matched sub-mails go straight into that sub-mail's Inbox.
 * - Unmatched (*@buildxsvce.me) catch-all addresses are tagged `isCatchAll: true` and routed to
 *   the Catch-All / Backup inbox (`adminbuildx@gmail.com`), and automatically attach if that
 *   sub-mail is later created!
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const secret = process.env.INBOUND_EMAIL_SECRET?.trim() || "";
  const signature =
    req.headers.get("x-buildx-signature") ??
    req.headers.get("x-webhook-signature") ??
    req.headers.get("x-hub-signature-256");

  const signedOk = Boolean(secret && verifyHmacSignature(secret, rawBody, signature));
  if (!signedOk) {
    // Allow authenticated Super Admin / Staff to trigger inbound test simulation from UI
    const auth = await requireStaffAuth(req);
    if (auth.errorResponse) {
      return NextResponse.json({ error: "Invalid inbound webhook signature." }, { status: 401 });
    }
  }

  let parsed: InboundEmailPayload;
  try {
    parsed = JSON.parse(rawBody) as InboundEmailPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const fromParsed = extractAddress(parsed.from);
  const fromEmail = (parsed.fromEmail?.trim().toLowerCase() || fromParsed.email).trim();
  const fromName = (
    parsed.fromName?.trim() ||
    fromParsed.name ||
    fromEmail.split("@")[0] ||
    "External Sender"
  ).trim();

  const toParsed = extractAddress(parsed.to);
  const toEmail = (parsed.toEmail?.trim().toLowerCase() || toParsed.email).trim();

  if (!fromEmail || !toEmail) {
    return NextResponse.json(
      { error: "Both from and to addresses are required." },
      { status: 400 },
    );
  }

  const subject = String(parsed.subject ?? "(No subject)").trim() || "(No subject)";
  const textBody = String(parsed.bodyText ?? parsed.text ?? "").trim();
  const htmlBody =
    typeof (parsed.bodyHtml ?? parsed.html) === "string"
      ? String(parsed.bodyHtml ?? parsed.html)
      : null;
  const receivedAt = parsed.receivedAt || new Date().toISOString();

  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());

  // Check if the target sub-mail exists in email_sender_identities
  const { data: allSenders } = await supabase
    .from("email_sender_identities")
    .select("id, email_address, display_name, is_enabled");

  const matchedSender = (allSenders ?? []).find(
    (s) => s.email_address.toLowerCase() === toEmail && s.is_enabled,
  );

  // If no dashboard account exists for this recipient, do NOT store it in the dashboard inbox —
  // Cloudflare routes non-existent *@buildxsvce.me mail exclusively to adminbuildx@gmail.com.
  if (!matchedSender) {
    return NextResponse.json({
      ok: true,
      storedInDashboard: false,
      mailbox: toEmail,
      backupMailbox: BACKUP_MAILBOX_EMAIL,
      note: `No active account for ${toEmail}; delivered to ${BACKUP_MAILBOX_EMAIL} only.`,
    });
  }

  const senderIdentityId = matchedSender.id;

  // Create/link thread
  const { data: threadRow } = await supabase
    .from("email_threads")
    .insert({
      subject,
      external_thread_id: parsed.messageId ?? null,
    })
    .select("id")
    .maybeSingle();

  const normalizedAttachments = Array.isArray(parsed.attachments)
    ? parsed.attachments.map((att, idx) => ({
        id: att.key ?? `att-${idx + 1}`,
        name: att.filename ?? att.name ?? `attachment-${idx + 1}`,
        mimeType: att.contentType ?? att.mimeType ?? "application/octet-stream",
        size: att.size ?? 0,
      }))
    : [];

  const payloadMeta: Record<string, unknown> = {
    folder: "inbox",
    direction: "inbound",
    mailbox: matchedSender.email_address.toLowerCase(),
    matchedSubMail: matchedSender.email_address.toLowerCase(),
    isCatchAll: false,
    backupForwardedTo: parsed.backupForwardedTo ?? BACKUP_MAILBOX_EMAIL,
    fromName,
    fromEmail,
    platform: detectMailPlatform(fromEmail),
    recipients: [{ name: matchedSender.display_name, email: matchedSender.email_address }],
    read: false,
    starred: false,
    category: "Inbound Mail",
    rawKey: parsed.rawKey ?? null,
    spamScore: parsed.spamScore ?? null,
    attachments: normalizedAttachments,
  };

  const { data: inserted, error: insertErr } = await supabase
    .from("email_outbox")
    .insert({
      sender_identity_id: senderIdentityId,
      thread_id: threadRow?.id ?? null,
      to_email: toEmail,
      reply_to: fromEmail,
      subject,
      text_body: textBody || "(Empty message body)",
      html_body: htmlBody,
      status: "sent",
      attempts: 1,
      sent_at: receivedAt,
      payload: payloadMeta as unknown as NonNullable<Json>,
    })
    .select("id")
    .single();

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      ok: true,
      storedInDashboard: true,
      id: inserted.id,
      mailbox: matchedSender.email_address.toLowerCase(),
      backupMailbox: BACKUP_MAILBOX_EMAIL,
    },
    { status: 201 },
  );
}
