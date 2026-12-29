import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPPORT_EMAIL } from "./utils";

type Message = { to: string; subject: string; html: string; text: string; replyTo: string };

export type JoinReceipt = {
  fullName: string;
  email: string;
  phone: string;
  rollNumber: string;
  department: string;
  year: string;
  roleTitle: string;
  roleCode: string;
  reference: string;
  source: string;
};

const FROM = { name: "BuildX", email: "noreply@buildxsvce.me" };
const DEFAULT_TEAM_INBOX = "adminbuildx@gmail.com";

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );
}

function layout(input: {
  heading: string;
  paragraphs: string[];
  rows: [string, string][];
  button?: { label: string; url: string };
  after?: string[];
}): { html: string; text: string } {
  const p = (value: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155">${escapeHtml(value)}</p>`;
  const rows = input.rows.filter(([, value]) => value);
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f3f7fc;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
<tr><td style="padding:24px 28px 0;font-size:20px;font-weight:800;color:#0b1026">Build-<span style="color:#0055f5">X</span></td></tr>
<tr><td style="padding:20px 28px 28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0b1026">${escapeHtml(input.heading)}</h1>
${input.paragraphs.map(p).join("")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid #e2e8f0">
${rows
  .map(
    ([label, value]) =>
      `<tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-size:14px;color:#64748b;width:130px">${escapeHtml(label)}</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-size:14px;color:#0b1026">${escapeHtml(value)}</td></tr>`,
  )
  .join("")}
</table>
${
  input.button
    ? `<p style="margin:0 0 20px"><a href="${escapeHtml(input.button.url)}" style="display:inline-block;background:#0055f5;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:10px">${escapeHtml(input.button.label)}</a></p>`
    : ""
}
${(input.after ?? []).map(p).join("")}
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#64748b">BuildX, Sri Venkateswara College of Engineering</p>
</td></tr></table></body></html>`;
  const text = [
    input.heading,
    ...input.paragraphs,
    rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
    input.button ? `${input.button.label}: ${input.button.url}` : "",
    ...(input.after ?? []),
    "BuildX, Sri Venkateswara College of Engineering",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}

export function applicantMessage(receipt: JoinReceipt, manageUrl: string): Message {
  const { html, text } = layout({
    heading: "We received your application",
    paragraphs: [
      `Hello ${receipt.fullName}, thank you for applying to join the BuildX team. Your details are saved as shown below.`,
      "Please confirm that this application is yours.",
    ],
    rows: [
      ["Reference", receipt.reference],
      ["Role", `${receipt.roleTitle} (${receipt.roleCode})`],
      ["Name", receipt.fullName],
      ["Roll number", receipt.rollNumber],
      ["Department", receipt.department],
      ["Year", receipt.year],
      ["Mobile", receipt.phone],
    ],
    button: { label: "Confirm my application", url: manageUrl },
    after: [
      "We read every application and will email or call you if you are shortlisted.",
      `If you did not apply, open the same link and choose "This was not me". Something wrong in your details? Reply to this email.`,
    ],
  });
  return {
    to: receipt.email,
    subject: `BuildX application received (${receipt.reference})`,
    html,
    text,
    replyTo: SUPPORT_EMAIL,
  };
}

export function teamMessage(receipt: JoinReceipt, to: string, countToday: number): Message {
  const { html, text } = layout({
    heading: `New application: ${receipt.roleTitle}`,
    paragraphs: [`${receipt.fullName} applied. Applications today: ${countToday}.`],
    rows: [
      ["Reference", receipt.reference],
      ["Name", receipt.fullName],
      ["Email", receipt.email],
      ["Mobile", receipt.phone],
      ["Roll number", receipt.rollNumber],
      ["Department", receipt.department],
      ["Year", receipt.year],
      ["Came from", receipt.source || "Direct link"],
    ],
    button: { label: "Open applications", url: "https://admin.buildxsvce.me/applications" },
  });
  return {
    to,
    subject: `New BuildX application: ${receipt.fullName} (${receipt.roleCode})`,
    html,
    text,
    replyTo: receipt.email,
  };
}

/**
 * Providers limit how many emails go out each day, and the applicant's own email matters most.
 * The team gets one for each of the first 20 applications of the day, then one for every 25th.
 */
export function shouldTellTeam(countToday: number): boolean {
  return countToday <= 20 || countToday % 25 === 0;
}

type Vault = {
  backupEmail?: string;
  providers?: Record<string, { enabled?: boolean; apiKey?: string } | undefined>;
};

export async function loadMailSettings(admin: SupabaseClient) {
  const { data } = await admin
    .from("buildx_platform_settings")
    .select("setting_value")
    .eq("setting_key", "email_providers_vault")
    .maybeSingle();
  const vault = (data?.setting_value ?? {}) as Vault;
  const key = (id: string, fallback?: string) =>
    vault.providers?.[id]?.enabled === false
      ? ""
      : vault.providers?.[id]?.apiKey?.trim() || fallback?.trim() || "";
  return {
    resend: key("resend", process.env.RESEND_API_KEY),
    brevo: key("brave", process.env.BREVO_API_KEY),
    teamInbox: vault.backupEmail?.trim() || DEFAULT_TEAM_INBOX,
  };
}

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

/** Sends through Resend, and falls back to Brevo if Resend refuses or is over its limit. */
export async function sendMessage(
  keys: { resend: string; brevo: string },
  message: Message,
): Promise<boolean> {
  const attempts: [string, () => Promise<void>][] = [];
  if (keys.resend) {
    attempts.push([
      "Resend",
      () =>
        post(
          "https://api.resend.com/emails",
          { Authorization: `Bearer ${keys.resend}` },
          {
            from: `${FROM.name} <${FROM.email}>`,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
            reply_to: message.replyTo,
          },
        ),
    ]);
  }
  if (keys.brevo) {
    attempts.push([
      "Brevo",
      () =>
        post(
          "https://api.brevo.com/v3/smtp/email",
          { "api-key": keys.brevo },
          {
            sender: FROM,
            to: [{ email: message.to }],
            subject: message.subject,
            htmlContent: message.html,
            textContent: message.text,
            replyTo: { email: message.replyTo },
          },
        ),
    ]);
  }
  for (const [name, attempt] of attempts) {
    try {
      await attempt();
      return true;
    } catch (error) {
      console.error(`${name} did not send:`, error instanceof Error ? error.message : error);
    }
  }
  return false;
}
