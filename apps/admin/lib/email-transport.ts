import { currentSignerName, signEmail } from "@/lib/email-signature";
import {
  loadProviderVault,
  resolveEffectiveProviderKeys,
  type MailProviderId,
} from "@/lib/email-providers";
import nodemailer from "nodemailer";
import type { DispatchedFormalEmail } from "@/lib/analytics";

export interface SmtpRelayConfig {
  smtpHost: string;
  port: number;
  senderName: string;
  senderEmail: string;
}

export interface EmailDispatchResult {
  deliveryMode: "smtp" | "server_queue";
  attemptedSmtp: boolean;
  deliveredCount: number;
  providerUsed?: string;
  note: string;
}

export interface RelayAttachmentPayload {
  filename: string;
  content: Buffer;
  contentType?: string;
}

const PROVIDER_DISPLAY_LABEL: Record<MailProviderId, string> = {
  resend: "Resend",
  mai: "Mai",
  brave: "Brave",
};

interface SingleSendInput {
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: RelayAttachmentPayload[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildCleanMultipartHtml(input: SingleSendInput): string {
  if (input.html && input.html.trim()) return input.html;
  const paragraphs = (input.text || "")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 12px 0;line-height:1.58;color:#202124;font-size:14px;">${escapeHtml(block).replace(/\n/g, "<br />")}</p>`,
    )
    .join("");

  return `<div dir="ltr" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.58;color:#202124;">
  ${paragraphs || `<p style="margin:0 0 12px 0;color:#202124;font-size:14px;">${escapeHtml(input.subject)}</p>`}
  <div style="margin-top:18px;padding-top:10px;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;">
    ${escapeHtml(input.fromName)} &middot; ${escapeHtml(input.fromEmail)} &middot; BuildX SVCE
  </div>
</div>`;
}

async function sendViaResend(apiKey: string, input: SingleSendInput): Promise<string | null> {
  const html = buildCleanMultipartHtml(input);
  const replyTo = input.replyTo?.trim() || input.fromEmail;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${input.fromName} <${input.fromEmail}>`,
      to: [input.to],
      subject: input.subject,
      text: input.text || undefined,
      html,
      reply_to: replyTo,
      headers: {
        "X-Entity-Ref-ID": crypto.randomUUID(),
      },
      attachments:
        input.attachments && input.attachments.length > 0
          ? input.attachments.map((att) => ({
              filename: att.filename,
              content: att.content.toString("base64"),
            }))
          : undefined,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) {
    throw new Error(json.message || `Resend returned HTTP ${res.status}`);
  }
  return json.id ?? null;
}

async function sendViaMai(
  apiKey: string,
  secretKey: string,
  input: SingleSendInput,
): Promise<string | null> {
  const auth = Buffer.from(`${apiKey}:${secretKey}`).toString("base64");
  const html = buildCleanMultipartHtml(input);
  const replyTo = input.replyTo?.trim() || input.fromEmail;
  const message: Record<string, unknown> = {
    From: { Email: input.fromEmail, Name: input.fromName },
    To: [{ Email: input.to }],
    Subject: input.subject,
    TextPart: input.text,
    HTMLPart: html,
    ReplyTo: { Email: replyTo },
  };
  if (input.attachments && input.attachments.length > 0) {
    message.Attachments = input.attachments.map((att) => ({
      ContentType: att.contentType || "application/octet-stream",
      Filename: att.filename,
      Base64Content: att.content.toString("base64"),
    }));
  }

  const res = await fetch("https://api.mailjet.com/v3.1/send", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ Messages: [message] }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    Messages?: Array<{
      Status?: string;
      To?: Array<{ MessageUUID?: string }>;
      Errors?: Array<{ ErrorMessage?: string }>;
    }>;
    ErrorMessage?: string;
  };
  if (!res.ok) {
    throw new Error(json.ErrorMessage || `Mai returned HTTP ${res.status}`);
  }
  const first = json.Messages?.[0];
  if (first?.Status === "error") {
    throw new Error(first.Errors?.[0]?.ErrorMessage || "Mai rejected message");
  }
  return first?.To?.[0]?.MessageUUID ?? null;
}

async function sendViaBrave(apiKey: string, input: SingleSendInput): Promise<string | null> {
  const html = buildCleanMultipartHtml(input);
  const replyTo = input.replyTo?.trim() || input.fromEmail;
  const payload: Record<string, unknown> = {
    sender: { name: input.fromName, email: input.fromEmail },
    to: [{ email: input.to }],
    subject: input.subject,
    textContent: input.text,
    htmlContent: html,
    replyTo: { email: replyTo },
  };
  if (input.attachments && input.attachments.length > 0) {
    payload.attachment = input.attachments.map((att) => ({
      name: att.filename,
      content: att.content.toString("base64"),
    }));
  }

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string };
  if (!res.ok) {
    throw new Error(json.message || `Brave returned HTTP ${res.status}`);
  }
  return json.messageId ?? null;
}

/**
 * Sends a single email using the configured routing mode:
 * - Self mode: sends strictly via the selected active provider (or explicit override)
 * - Auto mode: tries enabled configured providers in priority order with automatic failover
 */
export async function sendEmailWithProviderRouting(
  input: SingleSendInput,
  providerOverride?: MailProviderId,
  options?: { skipBackupMirror?: boolean },
): Promise<
  | { ok: true; provider: MailProviderId; providerLabel: string; messageId: string | null }
  | { ok: false; error: string }
> {
  const vault = await loadProviderVault();
  const eff = resolveEffectiveProviderKeys(vault);

  const candidates: MailProviderId[] = providerOverride
    ? [providerOverride]
    : vault.routingMode === "self"
      ? [vault.activeProvider]
      : vault.priorityOrder;

  const eligible = candidates.filter((id) => {
    if (id === "resend")
      return (providerOverride === "resend" || eff.resend.enabled) && Boolean(eff.resend.apiKey);
    if (id === "mai")
      return (
        (providerOverride === "mai" || eff.mai.enabled) &&
        Boolean(eff.mai.apiKey && eff.mai.secretKey)
      );
    if (id === "brave")
      return (providerOverride === "brave" || eff.brave.enabled) && Boolean(eff.brave.apiKey);
    return false;
  });

  if (eligible.length === 0) {
    const targetName =
      vault.routingMode === "self"
        ? PROVIDER_DISPLAY_LABEL[providerOverride ?? vault.activeProvider]
        : "Resend, Mai, or Brave";
    return {
      ok: false,
      error: `No active API credentials configured for ${targetName}. Open Sub-Mails & Providers to configure keys.`,
    };
  }

  const dispatchSingle = async (
    id: MailProviderId,
    msg: SingleSendInput,
  ): Promise<string | null> => {
    if (id === "resend") return sendViaResend(eff.resend.apiKey, msg);
    if (id === "mai") return sendViaMai(eff.mai.apiKey, eff.mai.secretKey, msg);
    return sendViaBrave(eff.brave.apiKey, msg);
  };

  const errors: string[] = [];
  for (const id of eligible) {
    const label = PROVIDER_DISPLAY_LABEL[id];
    try {
      const messageId = await dispatchSingle(id, input);

      // Automatic outbound backup / duplicate mirror to adminbuildx@gmail.com
      const backupEmail = vault.backupEmail?.trim().toLowerCase();
      if (
        !options?.skipBackupMirror &&
        vault.mirrorOutbound &&
        backupEmail &&
        input.to.trim().toLowerCase() !== backupEmail
      ) {
        void dispatchSingle(id, {
          fromName: `${input.fromName} (Backup)`,
          fromEmail: input.fromEmail,
          to: backupEmail,
          subject: `[Backup · Sent from ${input.fromEmail}] ${input.subject}`,
          text: [
            `BuildX Outbound Backup Copy`,
            `From: ${input.fromName} <${input.fromEmail}>`,
            `To: ${input.to}`,
            `Provider: ${label}`,
            `---`,
            input.text,
          ].join("\n"),
          html: input.html,
          replyTo: input.fromEmail,
          attachments: input.attachments,
        }).catch(() => undefined);
      }

      return { ok: true, provider: id, providerLabel: label, messageId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : `${label} delivery failed`;
      errors.push(`${label}: ${msg}`);
    }
  }

  return { ok: false, error: errors.join(" | ") };
}

export async function dispatchEmailsThroughRelay(
  dispatches: DispatchedFormalEmail[],
  subject: string,
  config: SmtpRelayConfig,
  attachments: RelayAttachmentPayload[] = [],
): Promise<EmailDispatchResult> {
  const vault = await loadProviderVault();
  const eff = resolveEffectiveProviderKeys(vault);
  const hasApiProvider =
    Boolean(eff.resend.apiKey) ||
    Boolean(eff.mai.apiKey && eff.mai.secretKey) ||
    Boolean(eff.brave.apiKey);

  if (hasApiProvider) {
    const signer = await currentSignerName();
    let lastProviderLabel = PROVIDER_DISPLAY_LABEL[vault.activeProvider];
    try {
      for (const item of dispatches) {
        const result = await sendEmailWithProviderRouting({
          fromName: config.senderName,
          fromEmail: config.senderEmail,
          to: item.email,
          subject,
          text: signEmail(item.formattedEmail, signer),
          attachments,
        });
        if (!result.ok) {
          throw new Error(result.error);
        }
        lastProviderLabel = result.providerLabel;
      }
      const modeTag = vault.routingMode === "auto" ? "Auto" : "Self";
      return {
        deliveryMode: "smtp",
        attemptedSmtp: true,
        deliveredCount: dispatches.length,
        providerUsed: lastProviderLabel,
        note: `Delivered ${dispatches.length} email(s) via ${lastProviderLabel} (${modeTag} mode · ${config.senderEmail}).`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Provider delivery failed";
      return {
        deliveryMode: "server_queue",
        attemptedSmtp: true,
        deliveredCount: dispatches.length,
        note: `Queued ${dispatches.length} dispatch(es) (${msg}).`,
      };
    }
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpSecure = process.env.SMTP_SECURE === "true" || config.port === 465;

  if (!smtpUser || !smtpPass) {
    return {
      deliveryMode: "server_queue",
      attemptedSmtp: false,
      deliveredCount: dispatches.length,
      note: `Recorded ${dispatches.length} dispatch(es) in server queue (${config.smtpHost}:${config.port}).`,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.port,
      secure: smtpSecure,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 4000,
      greetingTimeout: 4000,
    });

    const signer = await currentSignerName();
    for (const item of dispatches) {
      await transporter.sendMail({
        from: `"${config.senderName}" <${config.senderEmail}>`,
        to: item.email,
        subject,
        text: signEmail(item.formattedEmail, signer),
        attachments:
          attachments.length > 0
            ? attachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
              }))
            : undefined,
      });
    }

    return {
      deliveryMode: "smtp",
      attemptedSmtp: true,
      deliveredCount: dispatches.length,
      note: `Delivered ${dispatches.length} email(s) via SMTP relay ${config.smtpHost}:${config.port}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP relay unavailable";
    return {
      deliveryMode: "server_queue",
      attemptedSmtp: true,
      deliveredCount: dispatches.length,
      note: `Queued ${dispatches.length} dispatch(es) locally (SMTP fallback: ${msg}).`,
    };
  }
}

export interface PersonalizedDispatchInputItem {
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  text: string;
  attachments?: RelayAttachmentPayload[];
}

export interface PersonalizedDispatchItemOutcome {
  recipientEmail: string;
  status: "Sent" | "Queued" | "Failed";
  error?: string;
}

export async function dispatchPersonalizedEmailItems(
  items: PersonalizedDispatchInputItem[],
  config: SmtpRelayConfig,
): Promise<{
  deliveryMode: "smtp" | "server_queue";
  attemptedSmtp: boolean;
  outcomes: PersonalizedDispatchItemOutcome[];
  note: string;
}> {
  const vault = await loadProviderVault();
  const eff = resolveEffectiveProviderKeys(vault);
  const hasApiProvider =
    Boolean(eff.resend.apiKey) ||
    Boolean(eff.mai.apiKey && eff.mai.secretKey) ||
    Boolean(eff.brave.apiKey);

  if (hasApiProvider) {
    const signer = await currentSignerName();
    const outcomes: PersonalizedDispatchItemOutcome[] = [];
    let lastProviderLabel = PROVIDER_DISPLAY_LABEL[vault.activeProvider];

    for (const item of items) {
      const result = await sendEmailWithProviderRouting({
        fromName: config.senderName,
        fromEmail: config.senderEmail,
        to: item.recipientEmail,
        subject: item.subject,
        text: signEmail(item.text, signer),
        attachments: item.attachments,
      });
      if (result.ok) {
        lastProviderLabel = result.providerLabel;
        outcomes.push({ recipientEmail: item.recipientEmail, status: "Sent" });
      } else {
        outcomes.push({
          recipientEmail: item.recipientEmail,
          status: "Failed",
          error: result.error,
        });
      }
    }

    const sentCount = outcomes.filter((o) => o.status === "Sent").length;
    const failedCount = outcomes.filter((o) => o.status === "Failed").length;
    const modeTag = vault.routingMode === "auto" ? "Auto" : "Self";
    return {
      deliveryMode: "smtp",
      attemptedSmtp: true,
      outcomes,
      note:
        failedCount > 0
          ? `Sent ${sentCount}/${items.length} via ${lastProviderLabel} (${modeTag} mode; ${failedCount} failed).`
          : `Delivered ${sentCount} personalized email(s) via ${lastProviderLabel} (${modeTag} mode · ${config.senderEmail}).`,
    };
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpSecure = process.env.SMTP_SECURE === "true" || config.port === 465;

  if (!smtpUser || !smtpPass) {
    return {
      deliveryMode: "server_queue",
      attemptedSmtp: false,
      outcomes: items.map((item) => ({
        recipientEmail: item.recipientEmail,
        status: "Queued",
      })),
      note: `Queued ${items.length} personalized dispatch(es) (no live provider configured).`,
    };
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.port,
    secure: smtpSecure,
    auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
  });

  const signer = await currentSignerName();
  const outcomes: PersonalizedDispatchItemOutcome[] = [];
  for (const item of items) {
    try {
      await transporter.sendMail({
        from: `"${config.senderName}" <${config.senderEmail}>`,
        to: item.recipientEmail,
        subject: item.subject,
        text: signEmail(item.text, signer),
        attachments:
          item.attachments && item.attachments.length > 0
            ? item.attachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
              }))
            : undefined,
      });
      outcomes.push({ recipientEmail: item.recipientEmail, status: "Sent" });
    } catch (err) {
      outcomes.push({
        recipientEmail: item.recipientEmail,
        status: "Failed",
        error: err instanceof Error ? err.message : "SMTP delivery failed",
      });
    }
  }

  const sentCount = outcomes.filter((o) => o.status === "Sent").length;
  const failedCount = outcomes.filter((o) => o.status === "Failed").length;

  return {
    deliveryMode: "smtp",
    attemptedSmtp: true,
    outcomes,
    note:
      failedCount > 0
        ? `Sent ${sentCount}/${items.length} via SMTP relay (${failedCount} failed).`
        : `Submitted ${sentCount} personalized email(s) via SMTP relay ${config.smtpHost}:${config.port}.`,
  };
}

export async function testSmtpConnection(
  config: SmtpRelayConfig,
  targetEmail: string,
  providerOverride?: MailProviderId,
): Promise<{
  ok: boolean;
  deliveryMode: "smtp" | "server_queue";
  providerUsed?: string;
  message: string;
}> {
  const result = await sendEmailWithProviderRouting(
    {
      fromName: config.senderName,
      fromEmail: config.senderEmail,
      to: targetEmail,
      subject: `${config.senderName} · Live Email Delivery Verification`,
      text: `Hello,\n\nThis is a verified test email from ${config.senderName} (${config.senderEmail}).\n\nRegards,\n${config.senderName}`,
    },
    providerOverride,
  );

  if (result.ok) {
    return {
      ok: true,
      deliveryMode: "smtp",
      providerUsed: result.providerLabel,
      message: `Live test email delivered via ${result.providerLabel} (${config.senderEmail}) to ${targetEmail}.`,
    };
  }

  return {
    ok: false,
    deliveryMode: "server_queue",
    message: result.error,
  };
}
