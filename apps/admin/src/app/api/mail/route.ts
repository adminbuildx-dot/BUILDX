import { NextRequest, NextResponse } from "next/server";
import { countMailboxFolders, filterMailMessages } from "@/lib/analytics";
import { requireAuth } from "@/lib/api-guard";
import { getPublicBuildXState } from "@/lib/server-store";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { MailFolder, MailMessage, MailRecipientRef } from "@/types/buildx";

export const dynamic = "force-dynamic";

const VALID_FOLDERS: MailFolder[] = ["inbox", "sent", "drafts", "trash"];

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { allowedRoles: ["super_admin", "admin"] });
  if (auth.errorResponse) return auth.errorResponse;

  const isFast = req.nextUrl.searchParams.get("fast") === "1";

  if (isFast) {
    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    const [{ data: outboxRows }, { data: emailSettingRow }] = await Promise.all([
      supabase
        .from("email_outbox")
        .select("id, to_email, subject, text_body, html_body, status, payload, sent_at, created_at")
        .order("created_at", { ascending: false })
        .limit(400),
      supabase
        .from("buildx_platform_settings")
        .select("setting_value")
        .eq("setting_key", "email")
        .maybeSingle(),
    ]);

    const settingObj =
      emailSettingRow?.setting_value &&
      typeof emailSettingRow.setting_value === "object" &&
      !Array.isArray(emailSettingRow.setting_value)
        ? (emailSettingRow.setting_value as Record<string, unknown>)
        : {};
    const fallbackSenderName =
      typeof settingObj.senderName === "string" && settingObj.senderName
        ? settingObj.senderName
        : "BuildX Support";
    const fallbackSenderEmail =
      typeof settingObj.senderEmail === "string" && settingObj.senderEmail
        ? settingObj.senderEmail
        : "support@buildxsvce.me";

    const messages: MailMessage[] = (outboxRows ?? []).map((o) => {
      const p =
        o.payload && typeof o.payload === "object" && !Array.isArray(o.payload)
          ? (o.payload as Record<string, unknown>)
          : {};
      const statusLower = (o.status ?? "").toLowerCase();
      const isInbound =
        p.direction === "inbound" || p.folder === "inbox" || statusLower === "received";
      const folder: MailMessage["folder"] =
        statusLower === "draft"
          ? "drafts"
          : statusLower === "archived"
            ? "trash"
            : isInbound
              ? "inbox"
              : "sent";
      const recipients: MailRecipientRef[] =
        Array.isArray(p.recipients) && p.recipients.length > 0
          ? p.recipients
              .map((entry): MailRecipientRef | null => {
                if (typeof entry === "string" && entry.trim()) {
                  return { name: entry.trim(), email: entry.trim() };
                }
                if (
                  entry &&
                  typeof entry === "object" &&
                  typeof (entry as { email?: unknown }).email === "string"
                ) {
                  const obj = entry as {
                    name?: string;
                    email: string;
                    role?: string;
                    departmentCode?: string;
                  };
                  return {
                    name: obj.name?.trim() || obj.email.trim(),
                    email: obj.email.trim(),
                    role: obj.role as MailRecipientRef["role"],
                    departmentCode: obj.departmentCode,
                  };
                }
                return null;
              })
              .filter((item): item is MailRecipientRef => item !== null)
          : o.to_email
            ? [{ name: o.to_email, email: o.to_email }]
            : [];

      const resolvedFromName =
        typeof p.fromName === "string" && p.fromName.trim()
          ? p.fromName.trim()
          : fallbackSenderName;
      const resolvedFromEmail =
        typeof p.fromEmail === "string" && p.fromEmail.trim()
          ? p.fromEmail.trim()
          : fallbackSenderEmail;
      const rawIso = o.sent_at ?? o.created_at;

      return {
        id: o.id,
        folder,
        fromName: resolvedFromName,
        fromEmail: resolvedFromEmail,
        fromRole: isInbound ? undefined : "Admin",
        to: recipients,
        subject: o.subject,
        body: o.text_body ?? o.html_body ?? "",
        snippet: (o.text_body ?? o.subject).slice(0, 140),
        timestamp: rawIso.slice(0, 16).replace("T", " "),
        isoTimestamp: rawIso,
        read: typeof p.read === "boolean" ? p.read : folder !== "inbox",
        starred: Boolean(p.starred),
        category:
          typeof p.category === "string"
            ? p.category
            : folder === "drafts"
              ? "Draft"
              : isInbound
                ? "Inbound Mail"
                : "Outbox",
        projectCode: typeof p.project_code === "string" ? p.project_code : undefined,
        attachments: Array.isArray(p.attachments)
          ? (p.attachments as MailMessage["attachments"])
          : undefined,
        deliveryMode:
          statusLower === "sent" || statusLower === "received" ? "smtp" : "server_queue",
        direction: isInbound ? "inbound" : "outbound",
        mailbox:
          typeof p.mailbox === "string" ? p.mailbox : isInbound ? o.to_email : resolvedFromEmail,
        isCatchAll: Boolean(p.isCatchAll),
        platform: typeof p.platform === "string" ? p.platform : undefined,
        backupForwardedTo:
          typeof p.backupForwardedTo === "string" ? p.backupForwardedTo : undefined,
      };
    });

    const counts = countMailboxFolders(messages);
    return NextResponse.json({ messages, counts });
  }

  const state = await getPublicBuildXState(auth.user);
  const folderParam = req.nextUrl.searchParams.get("folder") as MailFolder | null;
  const query = req.nextUrl.searchParams.get("q") ?? "";
  const filterParam = (req.nextUrl.searchParams.get("filter") ?? "all") as
    "all" | "unread" | "starred";

  const counts = countMailboxFolders(state.mailbox);
  const messages =
    folderParam && VALID_FOLDERS.includes(folderParam)
      ? filterMailMessages(state.mailbox, {
          folder: folderParam,
          query,
          filter: filterParam,
        })
      : state.mailbox;

  return NextResponse.json({ messages, counts });
}
