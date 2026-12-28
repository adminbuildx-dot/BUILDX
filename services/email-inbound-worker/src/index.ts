import PostalMime from "postal-mime";
import { toPayload } from "./normalize";

export interface Env {
  MAIL_BUCKET?: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  RESEND_API_KEY?: string;
  BACKUP_FORWARD: string;
  FALLBACK_FORWARD: string;
  MAX_ATTACHMENT_BYTES: string;
}

const MAX_RAW_BYTES = 40 * 1024 * 1024;
const MAX_RESEND_ATTACHMENT_BYTES = 10 * 1024 * 1024;

async function readRaw(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

/**
 * Clean conversational HTML (no marketing card/gray background wrapper so Gmail places in Primary,
 * and no cross-domain Reply-To spoofing flags).
 */
function buildConversationalBackupHtml(params: {
  senderName: string;
  fromEmail: string;
  toEmail: string;
  isMatchedAccount: boolean;
  textBody: string;
  htmlBody?: string | null;
}): string {
  const bodyContent = params.htmlBody?.trim()
    ? params.htmlBody
    : `<div style="white-space:pre-wrap;">${escapeHtml(params.textBody)}</div>`;

  const routeNote = params.isMatchedAccount
    ? `BuildX Inbound Copy (${escapeHtml(params.toEmail)})`
    : `BuildX Unassigned Catch-All (${escapeHtml(params.toEmail)})`;

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.55;color:#202124;">
  <div style="padding:10px 12px;margin-bottom:14px;border-left:3px solid #1a73e8;background:#f8fafc;font-size:12px;color:#334155;">
    <div><strong>${routeNote}</strong></div>
    <div>From: ${escapeHtml(params.senderName)} &lt;<a href="mailto:${escapeHtml(params.fromEmail)}" style="color:#1a73e8;text-decoration:none;">${escapeHtml(params.fromEmail)}</a>&gt;</div>
    <div>To: ${escapeHtml(params.toEmail)}</div>
  </div>
  <div>${bodyContent}</div>
</div>`;
}

export default {
  async email(message: ForwardableEmailMessage, env: Env) {
    if (message.rawSize > MAX_RAW_BYTES) {
      message.setReject("Message too large for BuildX (40 MB limit)");
      return;
    }

    const receivedAt = new Date().toISOString();
    const id = crypto.randomUUID();
    const datePath = receivedAt.slice(0, 7).replace("-", "/");
    const toEmail = message.to.trim().toLowerCase();
    const fromEmail = message.from.trim().toLowerCase();
    const backupTarget = (env.BACKUP_FORWARD || env.FALLBACK_FORWARD || "").trim();

    let backupDeliveredViaResend = false;

    try {
      // 1. Read & parse raw email stream FIRST
      const raw = await readRaw(message.raw);
      const parsed = await PostalMime.parse(raw);

      const maxAttachment = Number(env.MAX_ATTACHMENT_BYTES) || 25 * 1024 * 1024;
      const parsedAttachments: Array<{
        id: string;
        name: string;
        mimeType: string;
        size: number;
        filename: string;
        contentType: string;
        key: string;
        bytes: Uint8Array;
      }> = [];

      for (const [i, a] of (parsed.attachments ?? []).entries()) {
        const content =
          typeof a.content === "string"
            ? new TextEncoder().encode(a.content)
            : new Uint8Array(a.content);
        if (content.byteLength > maxAttachment) continue;
        const safeName = (a.filename ?? `attachment-${i + 1}`)
          .replace(/[^\w.\- ]+/g, "_")
          .slice(0, 120);
        const key = `inboxAttachment/${datePath}/${id}/${i}-${safeName}`;
        parsedAttachments.push({
          id: key,
          name: safeName,
          mimeType: a.mimeType || "application/octet-stream",
          size: content.byteLength,
          filename: safeName,
          contentType: a.mimeType || "application/octet-stream",
          key,
          bytes: content,
        });
      }

      const rawKey = `inboundRaw/${datePath}/${id}.eml`;
      const normalized = toPayload(
        parsed,
        { from: message.from, to: message.to },
        {
          rawKey,
          attachments: parsedAttachments.map(({ bytes: _b, ...meta }) => meta),
          receivedAt,
          spamScore: null,
        },
      );

      const senderDisplayName =
        (parsed.from?.name || "").trim() || fromEmail.split("@")[0] || "External Sender";
      const subject = (normalized.subject || "(No subject)").trim() || "(No subject)";
      const textBody = (normalized.text || "").trim() || "(Empty message body)";

      // 2. Look up matching active BuildX account in Supabase
      const sbUrl = (env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
      const sbKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
      let matchedSender: {
        id: string;
        email_address: string;
        display_name: string;
        is_enabled: boolean;
      } | null = null;

      if (sbUrl && sbKey) {
        const sbHeaders = {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          "Content-Type": "application/json",
        };

        const lookupRes = await fetch(
          `${sbUrl}/rest/v1/email_sender_identities?select=id,email_address,display_name,is_enabled&email_address=ilike.${encodeURIComponent(toEmail)}&limit=1`,
          { headers: sbHeaders },
        );
        if (lookupRes.ok) {
          const matchedRows = (await lookupRes.json()) as Array<{
            id: string;
            email_address: string;
            display_name: string;
            is_enabled: boolean;
          }>;
          if (matchedRows[0]?.is_enabled) {
            matchedSender = matchedRows[0];
          }
        }

        // Store in R2 + Supabase Dashboard Inbox ONLY when an active account exists
        if (matchedSender) {
          if (env.MAIL_BUCKET) {
            try {
              await env.MAIL_BUCKET.put(rawKey, raw, {
                httpMetadata: { contentType: "message/rfc822" },
              });
              for (const att of parsedAttachments) {
                await env.MAIL_BUCKET.put(att.key, att.bytes, {
                  httpMetadata: { contentType: att.mimeType },
                });
              }
            } catch (r2Err) {
              console.error("R2 upload error", { error: String(r2Err) });
            }
          }

          let threadId: string | null = null;
          const threadRes = await fetch(`${sbUrl}/rest/v1/email_threads`, {
            method: "POST",
            headers: { ...sbHeaders, Prefer: "return=representation" },
            body: JSON.stringify({
              subject,
              external_thread_id: normalized.messageId ?? null,
            }),
          });
          if (threadRes.ok) {
            const tRows = (await threadRes.json()) as Array<{ id: string }>;
            threadId = tRows[0]?.id ?? null;
          }

          const payloadMeta = {
            folder: "inbox",
            direction: "inbound",
            mailbox: matchedSender.email_address.toLowerCase(),
            matchedSubMail: matchedSender.email_address.toLowerCase(),
            isCatchAll: false,
            backupForwardedTo: backupTarget || null,
            fromName: senderDisplayName,
            fromEmail,
            platform: detectMailPlatform(fromEmail),
            recipients: [{ name: matchedSender.display_name, email: matchedSender.email_address }],
            read: false,
            starred: false,
            category: "Inbound",
            rawKey,
            attachments: parsedAttachments.map((att) => ({
              id: att.id,
              name: att.name,
              mimeType: att.mimeType,
              size: att.size,
            })),
          };

          const insertRes = await fetch(`${sbUrl}/rest/v1/email_outbox`, {
            method: "POST",
            headers: { ...sbHeaders, Prefer: "return=minimal" },
            body: JSON.stringify({
              sender_identity_id: matchedSender.id,
              thread_id: threadId,
              to_email: matchedSender.email_address.toLowerCase(),
              reply_to: fromEmail,
              subject,
              text_body: textBody,
              html_body: normalized.html ?? null,
              status: "sent",
              attempts: 1,
              sent_at: receivedAt,
              payload: payloadMeta,
            }),
          });
          if (!insertRes.ok) {
            console.error("Supabase inbox insert failed", { status: insertRes.status });
          }
        }
      }

      // 3. Deliver backup copy to adminbuildx@gmail.com with 100% same-domain alignment
      //    (No external display-name spoofing and no cross-domain Reply-To, matching the exact
      //    format proven to land in Gmail Primary Inbox!)
      const resendKey = (env.RESEND_API_KEY || "").trim();
      if (resendKey && backupTarget && !backupTarget.toLowerCase().endsWith("@buildxsvce.me")) {
        const senderAddr = matchedSender
          ? matchedSender.email_address.toLowerCase()
          : "noreply@buildxsvce.me";
        const accountLabel = matchedSender
          ? `${matchedSender.display_name} (Inbox)`
          : "BuildX Mail (Catch-All)";
        const backupFrom = `${accountLabel} <${senderAddr}>`;
        const backupSubject = matchedSender
          ? `[Inbox · ${toEmail}] ${subject}`
          : `[Catch-All · ${toEmail}] ${subject}`;

        const resendAttachments = parsedAttachments
          .filter((att) => att.bytes.byteLength <= MAX_RESEND_ATTACHMENT_BYTES)
          .map((att) => ({
            filename: att.filename,
            content: uint8ToBase64(att.bytes),
          }));

        const plainBackupText = [
          `BuildX Inbound Backup Copy`,
          `From: ${senderDisplayName} <${fromEmail}>`,
          `To: ${toEmail}`,
          `---`,
          textBody,
        ].join("\n");

        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: backupFrom,
            to: [backupTarget],
            reply_to: senderAddr,
            subject: backupSubject,
            text: plainBackupText,
            html: buildConversationalBackupHtml({
              senderName: senderDisplayName,
              fromEmail,
              toEmail,
              isMatchedAccount: Boolean(matchedSender),
              textBody,
              htmlBody: normalized.html,
            }),
            headers: {
              "X-Entity-Ref-ID": id,
            },
            attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
          }),
        });

        if (resendRes.ok) {
          backupDeliveredViaResend = true;
          console.log("Primary-aligned backup delivered via Resend", { backupTarget, toEmail });
        } else {
          const errTxt = await resendRes.text().catch(() => "");
          console.error("Resend backup failed; falling back to message.forward", {
            status: resendRes.status,
            errTxt,
          });
        }
      }
    } catch (error) {
      console.error("inbound email processing error", {
        id,
        from: fromEmail,
        to: toEmail,
        error: String(error),
      });
    } finally {
      if (
        !backupDeliveredViaResend &&
        backupTarget &&
        !backupTarget.toLowerCase().endsWith("@buildxsvce.me")
      ) {
        try {
          await message.forward(backupTarget);
        } catch (fwdErr) {
          console.error("fallback forward failed", { backupTarget, error: String(fwdErr) });
        }
      }
    }
  },
} satisfies ExportedHandler<Env>;
