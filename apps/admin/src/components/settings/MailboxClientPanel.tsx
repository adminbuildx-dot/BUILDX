"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  AlignJustify,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileEdit,
  Filter,
  Inbox,
  Layers,
  LayoutList,
  LayoutTemplate,
  Mail,
  Maximize2,
  PanelLeft,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input-primitives";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  EmailAttachmentList,
  EmailAttachmentsBar,
} from "@/components/settings/EmailAttachmentsBar";
import {
  BuildXBrandMark,
  detectEmailPlatform,
  MailPlatformBadge,
  MailPlatformIcon,
  SenderAvatar,
} from "@/components/settings/MailPlatformBadges";
import {
  AnimatedEnvelopeIcon,
  AnimatedForwardIcon,
  AnimatedPenIcon,
  AnimatedReplyIcon,
  AnimatedSendIcon,
  AnimatedSparklesIcon,
  AnimatedStarIcon,
  AnimatedTrashIcon,
} from "@/components/settings/AnimatedMailIcons";
import type { EmailSenderIdentity } from "@/components/settings/EmailSendersPanel";
import { useBuildX } from "@/context/BuildXContext";
import {
  countMailboxFolders,
  filterMailMessages,
  getAllDirectoryRecipients,
  parseRecipientInputList,
  validateComposeMailInput,
} from "@/lib/analytics";
import type {
  EmailAttachmentMeta,
  EmailTemplate,
  MailFolder,
  MailMessage,
  MailRecipientRef,
} from "@/types/buildx";

type SidebarView = MailFolder | "starred";
type ListDensity = "comfortable" | "compact";

const SMART_REPLY_STARTERS = [
  {
    label: "Received & reviewing",
    text: "Thank you for reaching out to Build-X SVCE. We have received your message and our team is reviewing the details.",
  },
  {
    label: "Approved — check portal",
    text: "Your request has been reviewed and approved. Please sign in to the Build-X Portal (app.buildxsvce.me) to view the latest status.",
  },
  {
    label: "Request SVCE Roll No.",
    text: "Could you please reply with your SVCE Roll Number, Department, and Build-X Project Code so we can assist you right away?",
  },
];

interface ComposeInitialState {
  key: string;
  mode: "new" | "reply" | "forward" | "draft";
  draftId?: string;
  inReplyToId?: string;
  to: MailRecipientRef[];
  subject: string;
  body: string;
  projectCode?: string;
  attachments?: EmailAttachmentMeta[];
}

const IST_SHORT_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  month: "short",
  day: "numeric",
});

const IST_FULL_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const IST_TIME_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function normalizeIntlSpaces(value: string): string {
  return value.replace(/[\u202f\u00a0]/g, " ");
}

function parseMailDate(msg: Pick<MailMessage, "isoTimestamp" | "timestamp">): Date | null {
  const raw = msg.isoTimestamp || msg.timestamp;
  if (!raw) return null;
  const normalized = raw.includes("T") ? raw : `${raw.replace(" ", "T")}:00Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatSmartListTime(
  msg: Pick<MailMessage, "isoTimestamp" | "timestamp">,
  isHydrated = true,
): string {
  const dt = parseMailDate(msg);
  if (!dt) return msg.timestamp.slice(5);

  // Deterministic SSR + initial hydration pass (zero server/client locale or clock drift)
  if (!isHydrated) {
    return normalizeIntlSpaces(IST_SHORT_DATE_FMT.format(dt));
  }

  const now = new Date();
  const isToday =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  if (isToday) {
    return normalizeIntlSpaces(IST_TIME_FMT.format(dt));
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    dt.getFullYear() === yesterday.getFullYear() &&
    dt.getMonth() === yesterday.getMonth() &&
    dt.getDate() === yesterday.getDate();

  if (isYesterday) return "Yesterday";

  return normalizeIntlSpaces(IST_SHORT_DATE_FMT.format(dt));
}

function formatSmartFullTime(
  msg: Pick<MailMessage, "isoTimestamp" | "timestamp">,
  isHydrated = true,
): string {
  const dt = parseMailDate(msg);
  if (!dt) return msg.timestamp;
  const formatted = normalizeIntlSpaces(IST_FULL_DATE_FMT.format(dt));
  if (!isHydrated) return formatted;

  const diffMins = Math.round((Date.now() - dt.getTime()) / 60000);
  if (diffMins >= 0 && diffMins < 1) return `${formatted} (just now)`;
  if (diffMins >= 1 && diffMins < 60) return `${formatted} (${diffMins}m ago)`;
  const diffHours = Math.round(diffMins / 60);
  if (diffHours >= 1 && diffHours < 24) return `${formatted} (${diffHours}h ago)`;
  return formatted;
}

function ComposeMailDialog({
  open,
  initial,
  senderName,
  senderEmail,
  onOpenChange,
}: {
  open: boolean;
  initial: ComposeInitialState;
  senderName: string;
  senderEmail: string;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, sendMailCompose, saveMailDraft } = useBuildX();
  const directory = useMemo(() => getAllDirectoryRecipients(state), [state]);
  const templates = useMemo(() => state.emailTemplates ?? [], [state.emailTemplates]);

  const [recipients, setRecipients] = useState<MailRecipientRef[]>(initial.to);
  const [recipientEntry, setRecipientEntry] = useState("");
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [projectCode, setProjectCode] = useState(initial.projectCode ?? "");
  const [attachments, setAttachments] = useState<EmailAttachmentMeta[]>(initial.attachments ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<"send" | "draft" | null>(null);

  const filteredDirectory = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    const existingEmails = new Set(recipients.map((r) => r.email.toLowerCase()));
    return directory
      .filter((person) => !existingEmails.has(person.email.toLowerCase()))
      .filter((person) => {
        if (!q) return true;
        return (
          person.name.toLowerCase().includes(q) ||
          person.email.toLowerCase().includes(q) ||
          person.role.toLowerCase().includes(q) ||
          (person.departmentCode ?? "").toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [directory, directoryQuery, recipients]);

  const mergePendingEntry = (): {
    merged: MailRecipientRef[];
    invalidEmails: string[];
  } => {
    if (!recipientEntry.trim()) {
      return { merged: recipients, invalidEmails: [] };
    }
    const parsed = parseRecipientInputList(recipientEntry);
    const seen = new Set(recipients.map((r) => r.email.toLowerCase()));
    const merged = [...recipients];
    for (const r of parsed.recipients) {
      if (!seen.has(r.email.toLowerCase())) {
        seen.add(r.email.toLowerCase());
        merged.push(r);
      }
    }
    return { merged, invalidEmails: parsed.invalidEmails };
  };

  const commitRecipientEntry = () => {
    if (!recipientEntry.trim()) return;
    const { merged, invalidEmails } = mergePendingEntry();
    setRecipients(merged);
    if (invalidEmails.length > 0) {
      setErrors((prev) => ({
        ...prev,
        to: `Invalid email address: ${invalidEmails.join(", ")}`,
      }));
    } else {
      setRecipientEntry("");
      setErrors((prev) => ({ ...prev, to: "" }));
    }
  };

  const addDirectoryRecipient = (person: (typeof directory)[number]) => {
    const emailKey = person.email.toLowerCase();
    if (!recipients.some((r) => r.email.toLowerCase() === emailKey)) {
      setRecipients((prev) => [
        ...prev,
        {
          name: person.name,
          email: person.email,
          role: person.role,
          departmentCode: person.departmentCode,
        },
      ]);
    }
    setErrors((prev) => ({ ...prev, to: "" }));
    setDirectoryQuery("");
  };

  const removeRecipient = (email: string) => {
    setRecipients((prev) => prev.filter((r) => r.email.toLowerCase() !== email.toLowerCase()));
  };

  const applyComposeTemplate = (tpl: EmailTemplate) => {
    if (!subject.trim()) setSubject(tpl.subject);
    setBody((prev) => (prev.trim() ? `${tpl.body}\n\n${prev}` : tpl.body));
    setTemplatePickerOpen(false);
  };

  const handleSaveDraft = async () => {
    const { merged, invalidEmails } = mergePendingEntry();
    const validation = validateComposeMailInput({
      recipients: merged,
      invalidEmails,
      subject,
      body,
      isDraft: true,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting("draft");
    const res = await saveMailDraft({
      draftId: initial.draftId,
      to: merged,
      invalidEmails,
      subject,
      body,
      projectCode: projectCode.trim() || undefined,
      attachments,
    });
    setSubmitting(null);
    if (res.ok) {
      onOpenChange(false);
    } else if (res.errors) {
      setErrors(res.errors);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const { merged, invalidEmails } = mergePendingEntry();
    const validation = validateComposeMailInput({
      recipients: merged,
      invalidEmails,
      subject,
      body,
      isDraft: false,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setSubmitting("send");
    const res = await sendMailCompose({
      draftId: initial.draftId,
      to: merged,
      invalidEmails,
      subject,
      body,
      inReplyToId: initial.inReplyToId,
      category:
        initial.mode === "reply"
          ? "Reply"
          : initial.mode === "forward"
            ? "Forward"
            : "Direct Email",
      projectCode: projectCode.trim() || undefined,
      attachments,
    });
    setSubmitting(null);
    if (res.ok) {
      onOpenChange(false);
    } else if (res.errors) {
      setErrors(res.errors);
    }
  };

  const dialogHeading =
    initial.mode === "reply"
      ? "Reply"
      : initial.mode === "forward"
        ? "Forward Message"
        : initial.mode === "draft"
          ? "Edit Draft"
          : "New Message";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2 text-base">
            <BuildXBrandMark size={20} />
            {dialogHeading}
          </DialogTitle>
          <DialogDescription className="text-xs">
            From <span className="font-semibold text-slate-900">{senderName}</span>{" "}
            <span className="font-mono text-slate-600">&lt;{senderEmail}&gt;</span>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSend} noValidate className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="compose-to-input" className="text-xs">
                Recipients
              </Label>
              <div className="flex items-center gap-1.5">
                {templates.length > 0 && (
                  <Popover open={templatePickerOpen} onOpenChange={setTemplatePickerOpen}>
                    <PopoverTrigger
                      render={
                        <button
                          type="button"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-medium text-[#1967d2] transition hover:bg-blue-100/70"
                        />
                      }
                    >
                      <AnimatedSparklesIcon className="h-3.5 w-3.5" />
                      Insert Template
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-72 rounded-2xl p-2 shadow-xl">
                      <p className="px-2 py-1 text-[11px] font-semibold text-slate-500">
                        Insert saved template
                      </p>
                      <div className="bx-thin-scrollbar max-h-56 divide-y divide-slate-100 overflow-y-auto">
                        {templates.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyComposeTemplate(tpl)}
                            className="flex w-full cursor-pointer flex-col gap-0.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50"
                          >
                            <span className="truncate text-xs font-semibold text-slate-900">
                              {tpl.title}
                            </span>
                            <span className="truncate text-[11px] text-slate-500">
                              {tpl.subject}
                            </span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDirectoryOpen((v) => !v)}
                  className="h-7 gap-1 bg-white px-2.5 text-xs"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {directoryOpen ? "Hide directory" : "Directory"}
                </Button>
              </div>
            </div>

            {recipients.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                {recipients.map((r) => (
                  <span
                    key={r.email}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs text-slate-800 shadow-2xs"
                  >
                    <MailPlatformIcon
                      platform={detectEmailPlatform(r.email)}
                      className="h-3.5 w-3.5"
                    />
                    <span className="font-medium">{r.name}</span>
                    <span className="font-mono text-[11px] text-slate-500">&lt;{r.email}&gt;</span>
                    <button
                      type="button"
                      aria-label={`Remove ${r.email}`}
                      onClick={() => removeRecipient(r.email)}
                      className="cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Input
                id="compose-to-input"
                type="text"
                placeholder="Type email address(es) and press Enter…"
                value={recipientEntry}
                onChange={(e) => {
                  setRecipientEntry(e.target.value);
                  setErrors((prev) => ({ ...prev, to: "" }));
                }}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === ",") && recipientEntry.trim()) {
                    e.preventDefault();
                    commitRecipientEntry();
                  }
                }}
              />
              {recipientEntry.trim() && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={commitRecipientEntry}
                  className="shrink-0 bg-white text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              )}
            </div>

            {directoryOpen && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <Input
                  type="search"
                  aria-label="Search directory recipients"
                  placeholder="Search student, HOD, principal, or department…"
                  value={directoryQuery}
                  onChange={(e) => setDirectoryQuery(e.target.value)}
                  className="h-8 bg-white text-xs"
                />
                <div className="bx-thin-scrollbar max-h-36 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                  {filteredDirectory.length === 0 ? (
                    <p className="p-3 text-center text-xs text-slate-500">
                      No matching directory contacts.
                    </p>
                  ) : (
                    filteredDirectory.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => addDirectoryRecipient(person)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{person.name}</p>
                          <p className="truncate font-mono text-[11px] text-slate-500">
                            {person.email}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {person.role}
                          {person.departmentCode ? ` · ${person.departmentCode}` : ""}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {errors.to && <p className="text-xs text-rose-600">{errors.to}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="compose-subject" className="text-xs">
                Subject
              </Label>
              <Input
                id="compose-subject"
                type="text"
                placeholder="Subject"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setErrors((prev) => ({ ...prev, subject: "" }));
                }}
              />
              {errors.subject && <p className="text-xs text-rose-600">{errors.subject}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="compose-project-code" className="text-xs">
                Project Tag
              </Label>
              <Input
                id="compose-project-code"
                type="text"
                placeholder="Optional (PR1)"
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value.toUpperCase())}
                className="font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="compose-body" className="text-xs">
              Message
            </Label>
            <Textarea
              id="compose-body"
              rows={7}
              placeholder="Write your message…"
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setErrors((prev) => ({ ...prev, body: "" }));
              }}
            />
            {errors.body && <p className="text-xs text-rose-600">{errors.body}</p>}
          </div>

          <EmailAttachmentsBar
            attachments={attachments}
            onChange={setAttachments}
            inputId="compose-attachments-input"
            disabled={submitting !== null}
          />

          <DialogFooter className="flex-wrap items-center justify-between gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              disabled={submitting !== null}
              onClick={handleSaveDraft}
              className="gap-1.5 bg-white text-xs"
            >
              <FileEdit className="h-3.5 w-3.5" />
              {submitting === "draft" ? "Saving…" : "Save Draft"}
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={submitting !== null}
                onClick={() => onOpenChange(false)}
                className="text-xs"
              >
                Discard
              </Button>
              <Button
                type="submit"
                disabled={submitting !== null}
                className="gap-1.5 bg-[#1a73e8] text-xs hover:bg-[#1557b0]"
              >
                <AnimatedSendIcon sending={submitting === "send"} />
                {submitting === "send" ? "Sending…" : "Send"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MailboxClientPanel({
  senderName,
  senderEmail,
  activeSenderAvatarUrl,
  composeTriggerSeq,
  mailboxScope = "active",
  senders = [],
  onScopeChange,
  onSelectActiveSender,
  onRequestAddAccount,
  onResetComposeTrigger,
}: {
  senderName: string;
  senderEmail: string;
  activeSenderAvatarUrl?: string | null;
  composeTriggerSeq: number;
  mailboxScope?: "active" | "all";
  senders?: EmailSenderIdentity[];
  onScopeChange?: (scope: "active" | "all") => void;
  onSelectActiveSender?: (sender: EmailSenderIdentity) => void | Promise<void>;
  onRequestAddAccount?: () => void;
  onResetComposeTrigger?: () => void;
}) {
  const { state, navigate, mutateMail, bulkMutateMail, sendMailCompose, showToast } = useBuildX();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const quickReplyRef = useRef<HTMLTextAreaElement | null>(null);
  const templates = useMemo(() => state.emailTemplates ?? [], [state.emailTemplates]);

  const mailbox = useMemo(() => {
    const all = (state.mailbox ?? []).filter((m) => !m.isCatchAll);
    if (mailboxScope === "all") return all;
    const target = senderEmail.trim().toLowerCase();
    return all.filter((m) => {
      const mBox = (m.mailbox ?? "").trim().toLowerCase();
      const mFrom = (m.fromEmail ?? "").trim().toLowerCase();
      const mToMatch = (m.to ?? []).some((r) => {
        const addr = typeof r === "string" ? r : (r?.email ?? "");
        return addr.trim().toLowerCase() === target;
      });
      return mBox === target || mFrom === target || mToMatch;
    });
  }, [state.mailbox, mailboxScope, senderEmail]);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => {
    setIsHydrated(true);
  }, []);
  const [activeView, setActiveView] = useState<SidebarView>("inbox");
  const [filterMode, setFilterMode] = useState<"all" | "unread" | "starred">("all");
  const [density, setDensity] = useState<ListDensity>("comfortable");
  const [listPaneWidth, setListPaneWidth] = useState(388);
  const [isResizingPane, setIsResizingPane] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeMailId, setActiveMailId] = useState<string | null>(
    mailbox.find((m) => m.folder === "inbox")?.id ?? null,
  );
  const [composeState, setComposeState] = useState<ComposeInitialState | null>(null);
  const [lastHandledTrigger, setLastHandledTrigger] = useState(composeTriggerSeq);

  // Reading Pane UI interactions
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [quickTemplateOpen, setQuickTemplateOpen] = useState(false);

  // Docked Quick Reply state
  const [quickReplyBody, setQuickReplyBody] = useState("");
  const [quickReplySending, setQuickReplySending] = useState(false);

  const effectiveCompose: ComposeInitialState | null = useMemo(() => {
    if (composeState) return composeState;
    if (composeTriggerSeq > lastHandledTrigger) {
      return {
        key: `trigger-${composeTriggerSeq}`,
        mode: "new",
        to: [],
        subject: "",
        body: "",
      };
    }
    return null;
  }, [composeState, composeTriggerSeq, lastHandledTrigger]);

  // Draggable split-pane resizer (shadcn/ui Resizable Mail style)
  const startResizingListPane = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsResizingPane(true);
      const startX = e.clientX;
      const startW = listPaneWidth;

      const onMove = (ev: MouseEvent) => {
        const next = Math.min(560, Math.max(296, startW + (ev.clientX - startX)));
        setListPaneWidth(next);
      };
      const onUp = () => {
        setIsResizingPane(false);
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
    [listPaneWidth],
  );

  const counts = useMemo(() => countMailboxFolders(mailbox), [mailbox]);

  const visibleMessages = useMemo(() => {
    if (activeView === "starred") {
      const q = searchQuery.trim().toLowerCase();
      return mailbox
        .filter((msg) => {
          if (msg.folder === "trash" || !msg.starred) return false;
          if (filterMode === "unread" && msg.read) return false;
          if (!q) return true;
          const recipientsText = msg.to.map((t) => `${t.name} ${t.email}`).join(" ");
          const haystack = [
            msg.fromName,
            msg.fromEmail,
            recipientsText,
            msg.subject,
            msg.body,
            msg.projectCode ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        })
        .sort((a, b) =>
          (b.isoTimestamp ?? b.timestamp).localeCompare(a.isoTimestamp ?? a.timestamp),
        );
    }

    return filterMailMessages(mailbox, {
      folder: activeView,
      query: searchQuery,
      filter: filterMode,
    });
  }, [mailbox, activeView, searchQuery, filterMode]);

  const selectedMessage: MailMessage | null = useMemo(() => {
    if (visibleMessages.length === 0) return null;
    return visibleMessages.find((m) => m.id === activeMailId) ?? visibleMessages[0];
  }, [visibleMessages, activeMailId]);

  // Snap active selection immediately to the first visible thread whenever switching mailbox account or scope
  useEffect(() => {
    setSelectedIds([]);
  }, [senderEmail, mailboxScope]);

  useEffect(() => {
    setQuickReplyBody("");
    setDetailsOpen(false);
    setCopiedAddr(false);
  }, [selectedMessage?.id]);

  // Keyboard shortcuts (C = Compose, / = Search, J/K = Next/Prev, S = Star, R = Focus Quick Reply)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (e.target as HTMLElement | null)?.isContentEditable;
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        setComposeState({
          key: `shortcut-${Date.now()}`,
          mode: "new",
          to: [],
          subject: "",
          body: "",
        });
      } else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.key === "j" || e.key === "J") && visibleMessages.length > 0) {
        e.preventDefault();
        const curIdx = visibleMessages.findIndex((m) => m.id === selectedMessage?.id);
        const nextMsg = visibleMessages[Math.min(visibleMessages.length - 1, curIdx + 1)];
        if (nextMsg) {
          setActiveMailId(nextMsg.id);
          if (!nextMsg.read) void mutateMail(nextMsg.id, "mark_read");
        }
      } else if ((e.key === "k" || e.key === "K") && visibleMessages.length > 0) {
        e.preventDefault();
        const curIdx = visibleMessages.findIndex((m) => m.id === selectedMessage?.id);
        const prevMsg = visibleMessages[Math.max(0, curIdx - 1)];
        if (prevMsg) {
          setActiveMailId(prevMsg.id);
          if (!prevMsg.read) void mutateMail(prevMsg.id, "mark_read");
        }
      } else if ((e.key === "s" || e.key === "S") && selectedMessage) {
        e.preventDefault();
        void mutateMail(selectedMessage.id, "toggle_star");
      } else if ((e.key === "r" || e.key === "R") && selectedMessage) {
        e.preventDefault();
        quickReplyRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [visibleMessages, selectedMessage, mutateMail]);

  const allSelected =
    visibleMessages.length > 0 && visibleMessages.every((m) => selectedIds.includes(m.id));
  const someSelected = !allSelected && visibleMessages.some((m) => selectedIds.includes(m.id));

  const switchView = (nextView: SidebarView) => {
    setActiveView(nextView);
    setSelectedIds([]);
    if (nextView !== "inbox" && nextView !== "starred" && filterMode === "unread") {
      setFilterMode("all");
    }
    if (nextView === "starred") {
      const firstStarred = mailbox.find((m) => m.starred && m.folder !== "trash");
      setActiveMailId(firstStarred?.id ?? null);
      return;
    }
    const firstInFolder = filterMailMessages(mailbox, {
      folder: nextView,
      query: "",
      filter: "all",
    })[0];
    setActiveMailId(firstInFolder?.id ?? null);
  };

  const openNewCompose = () => {
    setLastHandledTrigger(composeTriggerSeq);
    onResetComposeTrigger?.();
    setComposeState({
      key: `new-${Date.now()}`,
      mode: "new",
      to: [],
      subject: "",
      body: "",
    });
  };

  const resolveReplyTarget = (msg: MailMessage): MailRecipientRef =>
    msg.folder === "sent" && msg.to[0] ? msg.to[0] : { name: msg.fromName, email: msg.fromEmail };

  const openReply = (msg: MailMessage, prefilledText?: string) => {
    const replyTarget = resolveReplyTarget(msg);
    const cleanSubject = msg.subject.startsWith("Re:") ? msg.subject : `Re: ${msg.subject}`;
    const quoted = `\n\n--- On ${formatSmartFullTime(msg)}, ${msg.fromName} <${msg.fromEmail}> wrote ---\n${msg.body}`;
    setComposeState({
      key: `reply-${msg.id}-${Date.now()}`,
      mode: "reply",
      inReplyToId: msg.id,
      to: [replyTarget],
      subject: cleanSubject,
      body: `${prefilledText ? prefilledText : ""}${quoted}`,
      projectCode: msg.projectCode,
    });
  };

  const openForward = (msg: MailMessage) => {
    const cleanSubject = msg.subject.startsWith("Fwd:") ? msg.subject : `Fwd: ${msg.subject}`;
    setComposeState({
      key: `fwd-${msg.id}-${Date.now()}`,
      mode: "forward",
      to: [],
      subject: cleanSubject,
      body: `\n\n--- Forwarded message ---\nFrom: ${msg.fromName} <${msg.fromEmail}>\nDate: ${formatSmartFullTime(msg)}\nSubject: ${msg.subject}\n\n${msg.body}`,
      projectCode: msg.projectCode,
      attachments: msg.attachments,
    });
  };

  const openDraftForEdit = (draft: MailMessage) => {
    setComposeState({
      key: `draft-${draft.id}-${Date.now()}`,
      mode: "draft",
      draftId: draft.id,
      to: draft.to,
      subject: draft.subject === "(no subject)" ? "" : draft.subject,
      body: draft.body,
      projectCode: draft.projectCode,
      attachments: draft.attachments,
    });
  };

  const handleSelectMessage = (msg: MailMessage) => {
    if (msg.folder === "drafts") {
      openDraftForEdit(msg);
      return;
    }
    setActiveMailId(msg.id);
    if (!msg.read) {
      void mutateMail(msg.id, "mark_read");
    }
  };

  const handleCopyAddress = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedAddr(true);
      showToast(`Copied ${email} to clipboard.`);
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      showToast("Unable to copy email address.");
    }
  };

  const handleDownloadTranscript = (msg: MailMessage) => {
    const lines = [
      `Subject: ${msg.subject}`,
      `From: ${msg.fromName} <${msg.fromEmail}>`,
      `To: ${msg.to.map((r) => `${r.name} <${r.email}>`).join(", ")}`,
      `Date: ${formatSmartFullTime(msg)}`,
      `Mailbox: ${msg.mailbox ?? senderEmail}`,
      ``,
      msg.body,
    ].join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${msg.subject.replace(/[^\w\- ]+/g, "").slice(0, 48) || "buildx-mail"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleQuickReplySubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedMessage || !quickReplyBody.trim() || quickReplySending) return;
    const replyTarget = resolveReplyTarget(selectedMessage);
    const cleanSubject = selectedMessage.subject.startsWith("Re:")
      ? selectedMessage.subject
      : `Re: ${selectedMessage.subject}`;

    setQuickReplySending(true);
    const res = await sendMailCompose({
      to: [replyTarget],
      subject: cleanSubject,
      body: quickReplyBody.trim(),
      inReplyToId: selectedMessage.id,
      category: "Reply",
      projectCode: selectedMessage.projectCode,
    });
    setQuickReplySending(false);
    if (res.ok) {
      setQuickReplyBody("");
    }
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (visibleMessages.length === 0) return;
    if (allSelected) {
      const visibleSet = new Set(visibleMessages.map((m) => m.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds(visibleMessages.map((m) => m.id));
    }
  };

  const runBulk = async (
    action:
      | "mark_read"
      | "mark_unread"
      | "star"
      | "unstar"
      | "move_to_trash"
      | "restore"
      | "delete_forever"
      | "empty_trash",
  ) => {
    const ok = await bulkMutateMail(selectedIds, action);
    if (ok) {
      setSelectedIds([]);
    }
  };

  const navItems: {
    id: SidebarView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    primaryBadge?: number;
    mutedCount?: number;
  }[] = [
    {
      id: "inbox",
      label: "Inbox",
      icon: Inbox,
      primaryBadge: counts.inboxUnread > 0 ? counts.inboxUnread : undefined,
      mutedCount: counts.inboxUnread === 0 && counts.inboxTotal > 0 ? counts.inboxTotal : undefined,
    },
    {
      id: "starred",
      label: "Starred",
      icon: Star,
      mutedCount: counts.starredTotal > 0 ? counts.starredTotal : undefined,
    },
    {
      id: "sent",
      label: "Sent",
      icon: Send,
      mutedCount: counts.sentTotal > 0 ? counts.sentTotal : undefined,
    },
    {
      id: "drafts",
      label: "Drafts",
      icon: FileEdit,
      primaryBadge: counts.draftsTotal > 0 ? counts.draftsTotal : undefined,
    },
    {
      id: "trash",
      label: "Trash",
      icon: Trash2,
      mutedCount: counts.trashTotal > 0 ? counts.trashTotal : undefined,
    },
  ];

  const matchingProject = selectedMessage?.projectCode
    ? state.projects.find((p) => p.code === selectedMessage.projectCode)
    : undefined;

  const enabledSenders = useMemo(() => senders.filter((s) => s.isEnabled), [senders]);

  const senderAvatarMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of senders) {
      if (s.avatarUrl) map.set(s.emailAddress.toLowerCase(), s.avatarUrl);
    }
    return map;
  }, [senders]);

  return (
    <>
      <div
        id="mailbox-workspace"
        className={`flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row ${
          isResizingPane ? "select-none" : ""
        }`}
      >
        {/* ==================== PANE 1: LEFT NAVIGATION RAIL ==================== */}
        {sidebarOpen && (
          <aside
            id="mailbox-folder-menu"
            aria-label="Mailbox navigation"
            className="flex w-full shrink-0 flex-col justify-between border-b border-slate-200/80 bg-[#f8fafd] p-3.5 lg:h-full lg:w-[238px] lg:border-r lg:border-b-0"
          >
            <div className="space-y-3">
              {/* Primary Animated Compose CTA */}
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                onClick={openNewCompose}
                className="group flex w-full cursor-pointer items-center justify-between rounded-2xl bg-[#1a73e8] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1557b0] hover:shadow-md"
              >
                <span className="flex items-center gap-2">
                  <AnimatedPenIcon className="h-4 w-4" />
                  Compose
                </span>
                <kbd className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/95">
                  C
                </kbd>
              </motion.button>

              {/* Scope Toggle: This Account vs Unified All Mail */}
              {onScopeChange && (
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/90 bg-slate-200/50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onScopeChange("active")}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition ${
                      mailboxScope === "active"
                        ? "bg-white font-semibold text-[#1a73e8] shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Mail className="h-3 w-3" />
                    Account
                  </button>
                  <button
                    type="button"
                    onClick={() => onScopeChange("all")}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition ${
                      mailboxScope === "all"
                        ? "bg-white font-semibold text-[#1a73e8] shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Layers className="h-3 w-3" />
                    All Mail
                  </button>
                </div>
              )}

              {/* Animated Mail Folders */}
              <nav
                aria-label="Mail folders"
                className="grid grid-cols-2 gap-1 sm:grid-cols-5 lg:grid-cols-1"
              >
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => switchView(item.id)}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? "font-semibold text-[#0b57d0]"
                          : "font-medium text-slate-700 hover:bg-slate-200/50 hover:text-slate-950"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bx-mail-active-folder-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-xl bg-[#d3e3fd]/85"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? "text-[#0b57d0]"
                              : item.id === "starred" && (counts.starredTotal ?? 0) > 0
                                ? "text-amber-500"
                                : "text-slate-500"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.primaryBadge === "number" ? (
                        <span
                          className={`relative z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                            active ? "bg-[#0b57d0] text-white" : "bg-[#1a73e8] text-white"
                          }`}
                        >
                          {item.primaryBadge}
                        </span>
                      ) : typeof item.mutedCount === "number" ? (
                        <span
                          className={`relative z-10 text-[11px] tabular-nums ${
                            active ? "font-semibold text-[#0b57d0]" : "text-slate-500"
                          }`}
                        >
                          {item.mutedCount}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Accounts Quick-Switch Rail with Thin Custom Scrollbar */}
            {enabledSenders.length > 0 && (
              <div className="mt-3 hidden min-h-0 flex-col border-t border-slate-200/80 pt-3 lg:flex">
                <div className="mb-1.5 flex shrink-0 items-center justify-between px-1.5">
                  <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    Mailboxes ({enabledSenders.length})
                  </span>
                  {onRequestAddAccount && (
                    <button
                      type="button"
                      onClick={onRequestAddAccount}
                      className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-[#1a73e8] transition hover:bg-blue-50"
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </button>
                  )}
                </div>

                <div className="bx-thin-scrollbar max-h-52 space-y-0.5 overflow-y-auto pr-1">
                  {enabledSenders.map((s) => {
                    const isCurrent =
                      mailboxScope === "active" &&
                      s.emailAddress.toLowerCase() === senderEmail.toLowerCase();
                    const shortAddr = s.emailAddress.split("@")[0];
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onScopeChange?.("active");
                          if (s.emailAddress.toLowerCase() !== senderEmail.toLowerCase()) {
                            void onSelectActiveSender?.(s);
                          }
                        }}
                        title={`${s.displayName} <${s.emailAddress}>`}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition ${
                          isCurrent
                            ? "bg-white font-semibold text-slate-900 shadow-2xs ring-1 ring-slate-200/90"
                            : "text-slate-600 hover:bg-white/75 hover:text-slate-900"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <SenderAvatar
                            name={s.displayName}
                            email={s.emailAddress}
                            avatarUrl={s.avatarUrl}
                            size="xs"
                          />
                          <span className="truncate font-mono text-[11px]">{shortAddr}@</span>
                        </span>
                        {(s.unreadCount ?? 0) > 0 ? (
                          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#1a73e8] px-1 text-[10px] font-bold text-white tabular-nums">
                            {s.unreadCount}
                          </span>
                        ) : isCurrent ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#1a73e8]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* ==================== PANE 2: RESIZABLE THREAD LIST ==================== */}
        <section
          aria-label="Mail threads"
          style={{ "--bx-list-w": `${listPaneWidth}px` } as React.CSSProperties}
          className="flex min-h-0 w-full shrink-0 flex-col border-b border-slate-200/80 bg-white lg:h-full lg:w-[var(--bx-list-w)] lg:border-b-0"
        >
          {/* Sticky Search & Filter Header */}
          <div className="shrink-0 space-y-2 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-label={sidebarOpen ? "Collapse folders sidebar" : "Expand folders sidebar"}
                title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <PanelLeft className="h-4 w-4" />
              </button>

              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label="Search mailbox"
                  placeholder={
                    mailboxScope === "all"
                      ? "Search all @buildxsvce.me mail… (/)"
                      : `Search ${senderEmail.split("@")[0]}@… (/)`
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-full rounded-xl border border-slate-200/90 bg-slate-50/80 pr-7 pl-8 text-xs text-slate-900 transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100/70 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Density Toggle (shadcn/ui Mail Toolbar control) */}
              <button
                type="button"
                onClick={() => setDensity((d) => (d === "comfortable" ? "compact" : "comfortable"))}
                title={
                  density === "comfortable"
                    ? "Switch to Compact density"
                    : "Switch to Comfortable density"
                }
                className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 sm:flex"
              >
                {density === "comfortable" ? (
                  <LayoutList className="h-3.5 w-3.5" />
                ) : (
                  <AlignJustify className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pl-1">
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={toggleSelectAll}
                  disabled={visibleMessages.length === 0}
                  aria-label="Select all visible emails"
                />
                <div
                  role="group"
                  aria-label="Filter messages"
                  className="flex items-center gap-0.5"
                >
                  {(["all", "unread", "starred"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFilterMode(mode)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] capitalize transition-colors ${
                        filterMode === mode
                          ? "bg-[#e8f0fe] font-semibold text-[#1967d2]"
                          : "font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {activeView === "trash" && counts.trashTotal > 0 ? (
                <button
                  type="button"
                  onClick={() => void runBulk("empty_trash")}
                  className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  Empty Trash
                </button>
              ) : (
                <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                  {visibleMessages.length} {visibleMessages.length === 1 ? "thread" : "threads"}
                </span>
              )}
            </div>

            {/* Contextual Bulk Toolbar */}
            <AnimatePresence>
              {selectedIds.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex flex-wrap items-center justify-between gap-2 overflow-hidden rounded-xl border border-blue-200 bg-[#eef5ff] px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-[#1967d2] tabular-nums">
                    {selectedIds.length} selected
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {activeView !== "trash" ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void runBulk("mark_read")}
                          className="h-6 bg-white px-2 text-[11px]"
                        >
                          Read
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void runBulk("mark_unread")}
                          className="h-6 bg-white px-2 text-[11px]"
                        >
                          Unread
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void runBulk("move_to_trash")}
                          className="h-6 bg-white px-2 text-[11px] text-rose-700"
                        >
                          Trash
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void runBulk("restore")}
                          className="h-6 bg-white px-2 text-[11px]"
                        >
                          Restore
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void runBulk("delete_forever")}
                          className="h-6 bg-white px-2 text-[11px] text-rose-700"
                        >
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Scrollable Message Rows */}
          <ul className="bx-thin-scrollbar max-h-[380px] min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto lg:max-h-none">
            {visibleMessages.length === 0 ? (
              <li className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <Image
                  src="/assets/icon_email_envelope.png"
                  alt="Empty mailbox"
                  width={44}
                  height={44}
                  className="h-11 w-11 object-contain opacity-85"
                />
                <p className="mt-3 text-xs font-semibold text-slate-800">
                  {searchQuery || filterMode !== "all"
                    ? "No matching conversations"
                    : `Your ${activeView} is clear`}
                </p>
                <p className="mt-1 max-w-[230px] text-[11px] text-slate-500">
                  {searchQuery || filterMode !== "all"
                    ? "Try clearing your search or filter pills."
                    : "New inbound emails stream here automatically in real time."}
                </p>
              </li>
            ) : (
              visibleMessages.map((msg) => {
                const isActive = selectedMessage?.id === msg.id;
                const isChecked = selectedIds.includes(msg.id);
                const isOutboundView = msg.folder === "sent" || msg.folder === "drafts";
                const counterpartyName = isOutboundView
                  ? msg.to.length > 0
                    ? `To: ${msg.to.map((r) => r.name).join(", ")}`
                    : "Draft (no recipient)"
                  : msg.fromName;
                const counterpartyEmail = isOutboundView
                  ? (msg.to[0]?.email ?? msg.fromEmail)
                  : msg.fromEmail;
                const platform = msg.platform || detectEmailPlatform(counterpartyEmail);
                const avatarUrl =
                  senderAvatarMap.get(counterpartyEmail.toLowerCase()) ??
                  (counterpartyEmail.toLowerCase() === senderEmail.toLowerCase()
                    ? activeSenderAvatarUrl
                    : undefined);

                return (
                  <li
                    key={msg.id}
                    className={`group relative flex items-start gap-2.5 border-l-[3px] px-3.5 transition-colors ${
                      density === "compact" ? "py-2" : "py-2.5"
                    } ${
                      isActive
                        ? "border-l-[#1a73e8] bg-[#e8f0fe]/75"
                        : !msg.read
                          ? "border-l-[#1a73e8] bg-[#f4f8ff]/65 hover:bg-[#eef4ff]"
                          : "border-l-transparent hover:bg-slate-50/90"
                    }`}
                  >
                    {/* Left Checkbox + Avatar with Corner Platform Logo */}
                    <div className="flex shrink-0 items-center gap-2 pt-0.5">
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleRowSelection(msg.id)}
                        aria-label={`Select email ${msg.subject}`}
                      />
                      <div className="relative">
                        <SenderAvatar
                          name={isOutboundView ? (msg.to[0]?.name ?? "Draft") : msg.fromName}
                          email={counterpartyEmail}
                          avatarUrl={avatarUrl}
                          size={density === "compact" ? "xs" : "sm"}
                        />
                        <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-white p-[1px] shadow-2xs">
                          <MailPlatformIcon platform={platform} className="h-3 w-3" />
                        </span>
                      </div>
                    </div>

                    {/* Message Summary Button */}
                    <button
                      type="button"
                      onClick={() => handleSelectMessage(msg)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {!msg.read && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-[#1a73e8]"
                              aria-label="Unread"
                            />
                          )}
                          <span
                            className={`truncate text-[13px] ${
                              !msg.read ? "font-bold text-slate-950" : "font-medium text-slate-800"
                            }`}
                          >
                            {counterpartyName}
                          </span>
                        </div>

                        <span
                          suppressHydrationWarning
                          className={`inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums group-hover:hidden ${
                            !msg.read ? "font-semibold text-[#1a73e8]" : "text-slate-400"
                          }`}
                        >
                          {msg.attachments && msg.attachments.length > 0 && (
                            <Paperclip className="h-3 w-3 text-slate-400" />
                          )}
                          {msg.starred && (
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          )}
                          {formatSmartListTime(msg, isHydrated)}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center gap-1.5">
                        <p
                          className={`min-w-0 flex-1 truncate text-xs ${
                            !msg.read
                              ? "font-semibold text-slate-900"
                              : "font-normal text-slate-700"
                          }`}
                        >
                          {msg.subject}
                        </p>
                        {mailboxScope === "all" && msg.mailbox && (
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-medium text-slate-600">
                            {msg.mailbox.split("@")[0]}@
                          </span>
                        )}
                        {msg.projectCode && (
                          <span className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-700">
                            {msg.projectCode}
                          </span>
                        )}
                      </div>

                      {density === "comfortable" && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{msg.snippet}</p>
                      )}
                    </button>

                    {/* Animated Hover Quick Actions */}
                    <div className="absolute top-2 right-2.5 hidden items-center gap-0.5 rounded-lg border border-slate-200/90 bg-white px-1 py-0.5 shadow-xs group-hover:flex">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void mutateMail(msg.id, "toggle_star");
                        }}
                        title={msg.starred ? "Remove star (S)" : "Star (S)"}
                        className="cursor-pointer rounded p-1 text-slate-400 hover:bg-amber-50/70 hover:text-amber-500"
                      >
                        <AnimatedStarIcon filled={msg.starred} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void mutateMail(msg.id, msg.read ? "mark_unread" : "mark_read");
                        }}
                        title={msg.read ? "Mark as unread" : "Mark as read"}
                        className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <AnimatedEnvelopeIcon open={!msg.read} />
                      </button>
                      {msg.folder !== "trash" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void mutateMail(msg.id, "move_to_trash");
                          }}
                          title="Move to trash"
                          className="cursor-pointer rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <AnimatedTrashIcon />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        {/* Draggable Split Handle (shadcn/ui ResizablePanelHandle inspired) */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize · Double-click to reset"
          onMouseDown={startResizingListPane}
          onDoubleClick={() => setListPaneWidth(388)}
          className={`group relative hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center border-l border-slate-200/80 transition-colors hover:bg-blue-50 lg:flex ${
            isResizingPane ? "bg-blue-100" : "bg-transparent"
          }`}
        >
          <span
            className={`h-8 w-1 rounded-full transition-colors ${
              isResizingPane ? "bg-[#1a73e8]" : "bg-slate-200 group-hover:bg-[#1a73e8]/70"
            }`}
          />
        </div>

        {/* ==================== PANE 3: READING & INLINE QUICK-REPLY PANE ==================== */}
        <section
          aria-label="Email reading pane"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white"
        >
          {!selectedMessage ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="relative flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-50 to-indigo-50 ring-1 ring-blue-100"
              >
                <Image
                  src="/assets/icon_email_envelope.png"
                  alt="Build-X Mail"
                  width={38}
                  height={38}
                  className="h-9 w-9 object-contain"
                />
              </motion.div>
              <p className="font-display mt-4 text-sm font-bold text-slate-800">
                Select a conversation to read
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Use{" "}
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  J
                </kbd>{" "}
                /{" "}
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  K
                </kbd>{" "}
                to browse threads, or press{" "}
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  C
                </kbd>{" "}
                to compose.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={openNewCompose}
                className="mt-4 gap-1.5 rounded-xl bg-[#1a73e8] text-xs hover:bg-[#1557b0]"
              >
                <AnimatedPenIcon className="h-3.5 w-3.5" />
                Compose Message
              </Button>
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-col">
              {/* Top Reading Action Toolbar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-6 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <MailPlatformBadge
                    email={
                      selectedMessage.direction === "inbound"
                        ? selectedMessage.fromEmail
                        : (selectedMessage.to[0]?.email ?? selectedMessage.fromEmail)
                    }
                    platform={selectedMessage.platform}
                  />
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
                    {selectedMessage.folder}
                  </span>
                  {selectedMessage.mailbox && (
                    <span className="hidden items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/60 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#1967d2] sm:inline-flex">
                      <BuildXBrandMark size={12} />
                      {selectedMessage.mailbox}
                    </span>
                  )}
                  {selectedMessage.projectCode && matchingProject ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${matchingProject.id}`)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {selectedMessage.projectCode}
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  ) : selectedMessage.projectCode ? (
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                      {selectedMessage.projectCode}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  {selectedMessage.folder === "drafts" && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openDraftForEdit(selectedMessage)}
                      className="h-8 gap-1.5 rounded-xl bg-[#1a73e8] text-xs hover:bg-[#1557b0]"
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      Edit Draft
                    </Button>
                  )}

                  {selectedMessage.folder !== "trash" && selectedMessage.folder !== "drafts" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openReply(selectedMessage)}
                        className="group h-8 gap-1.5 rounded-xl bg-white text-xs"
                      >
                        <AnimatedReplyIcon />
                        Reply
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openForward(selectedMessage)}
                        className="group h-8 gap-1.5 rounded-xl bg-white text-xs"
                      >
                        <AnimatedForwardIcon />
                        Forward
                      </Button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => void mutateMail(selectedMessage.id, "toggle_star")}
                    title={selectedMessage.starred ? "Unstar (S)" : "Star conversation (S)"}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-amber-50/60 hover:text-amber-500"
                  >
                    <AnimatedStarIcon filled={selectedMessage.starred} />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void mutateMail(
                        selectedMessage.id,
                        selectedMessage.read ? "mark_unread" : "mark_read",
                      )
                    }
                    title={selectedMessage.read ? "Mark as unread" : "Mark as read"}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                  >
                    <AnimatedEnvelopeIcon open={!selectedMessage.read} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadTranscript(selectedMessage)}
                    title="Download thread transcript (.txt)"
                    className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 sm:flex"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>

                  {selectedMessage.folder === "trash" ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void mutateMail(selectedMessage.id, "restore")}
                        className="h-8 gap-1 rounded-xl bg-white text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void mutateMail(selectedMessage.id, "delete_forever")}
                        className="h-8 gap-1 rounded-xl bg-white text-xs text-rose-700 hover:bg-rose-50"
                      >
                        <AnimatedTrashIcon />
                        Delete Forever
                      </Button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void mutateMail(selectedMessage.id, "move_to_trash")}
                      title="Move to trash"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-rose-600 transition hover:bg-rose-50"
                    >
                      <AnimatedTrashIcon />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Message Header + Body */}
              <div className="bx-thin-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-5 lg:px-8">
                <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                  {selectedMessage.subject}
                </h2>

                <div className="mt-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-start gap-3">
                    <SenderAvatar
                      name={selectedMessage.fromName}
                      email={selectedMessage.fromEmail}
                      avatarUrl={
                        senderAvatarMap.get(selectedMessage.fromEmail.toLowerCase()) ??
                        (selectedMessage.fromEmail.toLowerCase() === senderEmail.toLowerCase()
                          ? activeSenderAvatarUrl
                          : undefined)
                      }
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {selectedMessage.fromName}
                        </span>
                        <span className="font-mono text-xs text-slate-500">
                          &lt;{selectedMessage.fromEmail}&gt;
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyAddress(selectedMessage.fromEmail)}
                          title="Copy sender email"
                          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          {copiedAddr ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSearchQuery(selectedMessage.fromEmail)}
                          title="Filter threads with this address"
                          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-[#1a73e8]"
                        >
                          <Filter className="h-3 w-3" />
                        </button>
                      </div>

                      {/* Gmail-style 'to ... ▾' Expandable Routing & Security Metadata */}
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                        <span>
                          to{" "}
                          {selectedMessage.to.length > 0
                            ? selectedMessage.to
                                .map((r) =>
                                  r.name && r.name.toLowerCase() !== r.email.toLowerCase()
                                    ? `${r.name} <${r.email}>`
                                    : r.email,
                                )
                                .join(", ")
                            : "undisclosed recipients"}
                          {selectedMessage.recipientCount &&
                          selectedMessage.recipientCount > selectedMessage.to.length
                            ? ` (+${selectedMessage.recipientCount - selectedMessage.to.length} more)`
                            : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDetailsOpen((v) => !v)}
                          aria-expanded={detailsOpen}
                          title="Show message routing details"
                          className="inline-flex cursor-pointer items-center rounded px-1 py-0.5 text-[11px] text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <ChevronDown
                            className={`h-3 w-3 transition-transform ${
                              detailsOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>

                      <AnimatePresence>
                        {detailsOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            className="mt-2.5 grid max-w-md grid-cols-[76px_1fr] gap-x-3 gap-y-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-[11px]"
                          >
                            <span className="text-right text-slate-400">from:</span>
                            <span className="font-mono text-slate-800">
                              {selectedMessage.fromName} &lt;{selectedMessage.fromEmail}&gt;
                            </span>
                            <span className="text-right text-slate-400">to:</span>
                            <span className="font-mono text-slate-800">
                              {selectedMessage.to.map((r) => r.email).join(", ") || "—"}
                            </span>
                            <span className="text-right text-slate-400">date:</span>
                            <span suppressHydrationWarning className="text-slate-700">
                              {formatSmartFullTime(selectedMessage, isHydrated)}
                            </span>
                            <span className="text-right text-slate-400">mailbox:</span>
                            <span className="font-mono text-[#1967d2]">
                              {selectedMessage.mailbox ?? senderEmail}
                            </span>
                            <span className="text-right text-slate-400">security:</span>
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <ShieldCheck className="h-3 w-3" />
                              Standard TLS · Build-X Cloudflare Mail Routing
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <span
                    suppressHydrationWarning
                    className="text-xs font-medium text-slate-500 tabular-nums"
                  >
                    {formatSmartFullTime(selectedMessage, isHydrated)}
                  </span>
                </div>

                <div className="space-y-5 py-6">
                  <div className="font-sans text-[14px] leading-relaxed whitespace-pre-wrap text-slate-800">
                    {selectedMessage.body}
                  </div>

                  <EmailAttachmentList attachments={selectedMessage.attachments} />
                </div>
              </div>

              {/* Docked Inline Quick-Reply Composer with Smart Reply Chips & Template Quick-Insert */}
              {selectedMessage.folder !== "trash" && selectedMessage.folder !== "drafts" && (
                <form
                  onSubmit={(e) => void handleQuickReplySubmit(e)}
                  className="shrink-0 border-t border-slate-200/80 bg-[#f8fafd] px-6 py-3 lg:px-8"
                >
                  {/* 1-Click Smart Reply Starters (Superhuman / Gmail inspired) */}
                  <div className="bx-no-scrollbar mb-2 flex items-center gap-1.5 overflow-x-auto">
                    <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-400">
                      <AnimatedSparklesIcon className="h-3 w-3 text-[#1a73e8]" />
                      Quick starters:
                    </span>
                    {SMART_REPLY_STARTERS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          setQuickReplyBody(chip.text);
                          quickReplyRef.current?.focus();
                        }}
                        className="shrink-0 cursor-pointer rounded-full border border-blue-200/80 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1967d2] shadow-2xs transition hover:border-blue-400 hover:bg-blue-50"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs transition focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-1.5 text-[11px] text-slate-500">
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <AnimatedReplyIcon className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="truncate">
                          Reply to{" "}
                          <strong className="font-semibold text-slate-800">
                            {resolveReplyTarget(selectedMessage).name}
                          </strong>{" "}
                          <span className="font-mono">
                            &lt;{resolveReplyTarget(selectedMessage).email}&gt;
                          </span>
                        </span>
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
                        {templates.length > 0 && (
                          <Popover open={quickTemplateOpen} onOpenChange={setQuickTemplateOpen}>
                            <PopoverTrigger
                              render={
                                <button
                                  type="button"
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#1967d2] transition hover:bg-blue-50"
                                />
                              }
                            >
                              <LayoutTemplate className="h-3 w-3" />
                              Templates
                            </PopoverTrigger>
                            <PopoverContent
                              side="top"
                              align="end"
                              className="w-72 rounded-2xl p-2 shadow-xl"
                            >
                              <p className="px-2 py-1 text-[11px] font-semibold text-slate-500">
                                Insert template into reply
                              </p>
                              <div className="bx-thin-scrollbar max-h-48 divide-y divide-slate-100 overflow-y-auto">
                                {templates.map((tpl) => (
                                  <button
                                    key={tpl.id}
                                    type="button"
                                    onClick={() => {
                                      setQuickReplyBody(tpl.body);
                                      setQuickTemplateOpen(false);
                                      quickReplyRef.current?.focus();
                                    }}
                                    className="flex w-full cursor-pointer flex-col gap-0.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50"
                                  >
                                    <span className="truncate text-xs font-semibold text-slate-900">
                                      {tpl.title}
                                    </span>
                                    <span className="truncate text-[11px] text-slate-500">
                                      {tpl.category}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                        )}

                        <button
                          type="button"
                          onClick={() => openReply(selectedMessage, quickReplyBody)}
                          title="Pop out full composer (add attachments or extra recipients)"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Maximize2 className="h-3 w-3" />
                          Expand
                        </button>
                      </div>
                    </div>

                    <textarea
                      ref={quickReplyRef}
                      rows={2}
                      value={quickReplyBody}
                      onChange={(e) => setQuickReplyBody(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          (e.ctrlKey || e.metaKey) &&
                          e.key === "Enter" &&
                          quickReplyBody.trim()
                        ) {
                          e.preventDefault();
                          void handleQuickReplySubmit();
                        }
                      }}
                      placeholder={`Write a reply as ${senderName} (${senderEmail})… (Press R to focus)`}
                      className="w-full resize-none px-3.5 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />

                    <div className="flex items-center justify-between gap-2 bg-slate-50/60 px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openReply(selectedMessage, quickReplyBody)}
                          title="Attach files in full composer"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          Attach
                        </button>
                        <button
                          type="button"
                          onClick={() => openForward(selectedMessage)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
                        >
                          <AnimatedForwardIcon className="h-3.5 w-3.5" />
                          Forward
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="hidden text-[10px] text-slate-400 sm:inline">
                          Ctrl+Enter to send
                        </span>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!quickReplyBody.trim() || quickReplySending}
                          className="h-7 gap-1.5 rounded-xl bg-[#1a73e8] px-3.5 text-xs font-semibold hover:bg-[#1557b0]"
                        >
                          <AnimatedSendIcon sending={quickReplySending} className="h-3 w-3" />
                          {quickReplySending ? "Sending…" : "Send"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>
      </div>

      {effectiveCompose && (
        <ComposeMailDialog
          key={effectiveCompose.key}
          open={Boolean(effectiveCompose)}
          initial={effectiveCompose}
          senderName={senderName}
          senderEmail={senderEmail}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setComposeState(null);
              setLastHandledTrigger(composeTriggerSeq);
              onResetComposeTrigger?.();
            }
          }}
        />
      )}
    </>
  );
}
