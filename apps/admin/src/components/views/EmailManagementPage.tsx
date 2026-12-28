"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AtSign, Inbox, Keyboard, LayoutTemplate, Mail, Upload, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BulkEmailPanel } from "@/components/settings/BulkEmailPanel";
import {
  EmailSendersPanel,
  type EmailSenderIdentity,
  type PublicProviderVault,
} from "@/components/settings/EmailSendersPanel";
import {
  GmailAccountSwitcher,
  type MailboxAccountScope,
} from "@/components/settings/GmailAccountSwitcher";
import {
  EmailTemplatesPanel,
  type TemplateDispatchTarget,
} from "@/components/settings/EmailTemplatesPanel";
import { ExternalBulkEmailPanel } from "@/components/settings/ExternalBulkEmailPanel";
import { MailboxClientPanel } from "@/components/settings/MailboxClientPanel";
import { SingleEmailPanel } from "@/components/settings/SingleEmailPanel";
import { BuildXBrandMark } from "@/components/settings/MailPlatformBadges";
import { AnimatedFullscreenIcon } from "@/components/settings/AnimatedMailIcons";
import { useBuildX } from "@/context/BuildXContext";
import { countMailboxFolders, getAllDirectoryRecipients } from "@/lib/analytics";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { EmailTemplate } from "@/types/buildx";

type EmailTab = "mailbox" | "templates" | "single" | "bulk" | "external-bulk" | "senders";

interface EmailDraftState {
  subject: string;
  body: string;
  templateTitle: string | null;
}

const EMPTY_DRAFT: EmailDraftState = {
  subject: "",
  body: "",
  templateTitle: null,
};

const SHORTCUT_ITEMS: Array<{ keys: string[]; label: string }> = [
  { keys: ["C"], label: "Compose new email" },
  { keys: ["/"], label: "Search conversations" },
  { keys: ["F"], label: "Toggle Full Screen workspace" },
  { keys: ["J", "K"], label: "Next / Previous thread" },
  { keys: ["S"], label: "Star / Unstar selected thread" },
  { keys: ["R"], label: "Focus inline quick reply" },
  { keys: ["Ctrl", "Enter"], label: "Send quick reply" },
];

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

function getHashSnapshot(): EmailTab | null {
  const hash = window.location.hash;
  if (hash === "#external-bulk-mail") return "external-bulk";
  if (hash === "#bulk-email") return "bulk";
  if (hash === "#single-email") return "single";
  if (hash === "#templates" || hash === "#email-templates") return "templates";
  if (hash === "#senders" || hash === "#sub-mails") return "senders";
  if (hash === "#mailbox") return "mailbox";
  return null;
}

function getServerHashSnapshot(): EmailTab | null {
  return null;
}

export function EmailManagementPage({
  initialTab,
}: {
  initialTab?: EmailTab;
} = {}) {
  const { state, showToast, refreshMailboxFast, switchActiveMailSender } = useBuildX();

  const hashTab = useSyncExternalStore(subscribeHash, getHashSnapshot, getServerHashSnapshot);

  const [tabOverride, setTabOverride] = useState<EmailTab | null>(null);
  const [composeTriggerSeq, setComposeTriggerSeq] = useState(0);
  const [addAccountTriggerSeq, setAddAccountTriggerSeq] = useState(0);
  const [senders, setSenders] = useState<EmailSenderIdentity[]>([]);
  const [vault, setVault] = useState<PublicProviderVault | null>(null);
  const [mailboxScope, setMailboxScope] = useState<MailboxAccountScope>("active");
  const [liveConnected, setLiveConnected] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const syncInFlightRef = useRef(false);

  const refreshSendersAndVault = useCallback(async () => {
    try {
      const [sRes, vRes] = await Promise.all([
        fetch("/api/email/senders", { cache: "no-store" }),
        fetch("/api/email/providers", { cache: "no-store" }),
      ]);
      const sData = (await sRes.json()) as {
        senders?: EmailSenderIdentity[];
      };
      const vData = (await vRes.json()) as { vault?: PublicProviderVault };
      if (Array.isArray(sData.senders)) setSenders(sData.senders);
      if (vData.vault) setVault(vData.vault);
    } catch {
      // silent background fetch
    }
  }, []);

  const runSilentLiveSync = useCallback(async () => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    try {
      await refreshMailboxFast();
    } finally {
      syncInFlightRef.current = false;
    }
  }, [refreshMailboxFast]);

  // Fullscreen keyboard toggle ('F' to toggle, 'Escape' to exit when no dialog is open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (e.target as HTMLElement | null)?.isContentEditable;
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "f" || e.key === "F") {
        if (!document.querySelector('[role="dialog"]')) {
          e.preventDefault();
          setIsFullscreen((prev) => !prev);
        }
      } else if (e.key === "Escape" && isFullscreen) {
        if (!document.querySelector('[role="dialog"]')) {
          setIsFullscreen(false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  // Initial load + Real-time Supabase subscription + Silent background auto-sync
  useEffect(() => {
    void refreshSendersAndVault();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void runSilentLiveSync();
      }, 250);
    };

    const sb = getSupabaseBrowserClient();
    const channel = sb
      .channel("buildx-live-mailbox")
      .on("postgres_changes", { event: "*", schema: "public", table: "email_outbox" }, () =>
        scheduleSync(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "email_sender_identities" },
        () => {
          void refreshSendersAndVault();
        },
      )
      .subscribe((status) => {
        setLiveConnected(status === "SUBSCRIBED" || status === "TIMED_OUT");
      });

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void runSilentLiveSync();
      }
    }, 15000);

    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        scheduleSync();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(interval);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      void sb.removeChannel(channel);
    };
  }, [refreshSendersAndVault, runSilentLiveSync]);

  const handleSelectActiveSender = useCallback(
    (sender: EmailSenderIdentity) => {
      switchActiveMailSender(sender.displayName, sender.emailAddress);
    },
    [switchActiveMailSender],
  );

  // Compute live per-account unread/inbound/outbound counts directly from in-memory state.mailbox (0ms updates!)
  const liveSenders = useMemo(() => {
    if (senders.length === 0) return senders;
    const stats = new Map<string, { inbound: number; outbound: number; unread: number }>();
    for (const msg of state.mailbox ?? []) {
      if (msg.isCatchAll || msg.folder === "trash" || msg.folder === "drafts") continue;
      const isInbound = msg.direction === "inbound" || msg.folder === "inbox";
      const key = (isInbound ? (msg.mailbox ?? msg.to[0]?.email) : msg.fromEmail)
        ?.trim()
        .toLowerCase();
      if (!key) continue;
      const cur = stats.get(key) ?? { inbound: 0, outbound: 0, unread: 0 };
      if (isInbound) {
        cur.inbound += 1;
        if (!msg.read) cur.unread += 1;
      } else {
        cur.outbound += 1;
      }
      stats.set(key, cur);
    }
    return senders.map((s) => {
      const st = stats.get(s.emailAddress.toLowerCase());
      if (!st) {
        return { ...s, inboundCount: 0, outboundCount: 0, unreadCount: 0, totalHistoryCount: 0 };
      }
      return {
        ...s,
        inboundCount: st.inbound,
        outboundCount: st.outbound,
        unreadCount: st.unread,
        totalHistoryCount: st.inbound + st.outbound,
      };
    });
  }, [senders, state.mailbox]);

  const [singleDraft, setSingleDraft] = useState<EmailDraftState>(EMPTY_DRAFT);
  const [bulkDraft, setBulkDraft] = useState<EmailDraftState>(EMPTY_DRAFT);
  const [externalDraft, setExternalDraft] = useState<EmailDraftState>(EMPTY_DRAFT);

  const activeTab: EmailTab = tabOverride ?? hashTab ?? initialTab ?? "mailbox";

  const emailSettings = state.settings.email;
  const directoryCount = getAllDirectoryRecipients(state).length;
  const mailboxCounts = countMailboxFolders((state.mailbox ?? []).filter((m) => !m.isCatchAll));
  const templateCount = state.emailTemplates?.length ?? 0;

  const activeSenderProfile = liveSenders.find(
    (s) => s.emailAddress.toLowerCase() === emailSettings.senderEmail.toLowerCase(),
  );

  const handleUseTemplate = (template: EmailTemplate, target: TemplateDispatchTarget) => {
    const nextDraft: EmailDraftState = {
      subject: template.subject,
      body: template.body,
      templateTitle: template.title,
    };

    if (target === "single") {
      setSingleDraft(nextDraft);
      setTabOverride("single");
      showToast(`Loaded "${template.title}" into Direct Send.`);
    } else if (target === "bulk") {
      setBulkDraft(nextDraft);
      setTabOverride("bulk");
      showToast(`Loaded "${template.title}" into Campaigns.`);
    } else {
      setExternalDraft(nextDraft);
      setTabOverride("external-bulk");
      showToast(`Loaded "${template.title}" into CSV Outreach.`);
    }
  };

  const navTabs: {
    id: EmailTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: "primary" | "neutral";
  }[] = [
    {
      id: "mailbox",
      label: "Mail",
      icon: Inbox,
      badge: mailboxCounts.inboxUnread > 0 ? mailboxCounts.inboxUnread : undefined,
      badgeTone: "primary",
    },
    {
      id: "templates",
      label: "Templates",
      icon: LayoutTemplate,
      badge: templateCount > 0 ? templateCount : undefined,
      badgeTone: "neutral",
    },
    {
      id: "single",
      label: "Direct Send",
      icon: Mail,
    },
    {
      id: "bulk",
      label: "Campaigns",
      icon: Users,
      badge: directoryCount > 0 ? directoryCount : undefined,
      badgeTone: "neutral",
    },
    {
      id: "external-bulk",
      label: "CSV Outreach",
      icon: Upload,
    },
    {
      id: "senders",
      label: "Accounts & Routing",
      icon: AtSign,
      badge: senders.length > 0 ? senders.length : undefined,
      badgeTone: "neutral",
    },
  ];

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-white"
          : "flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-white"
      }
    >
      {/* Unified Edge-to-Edge Mail Suite App Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/85 bg-white px-4 py-2 lg:px-5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          {/* Official Build-X Brand Mark */}
          <button
            type="button"
            onClick={() => setTabOverride("mailbox")}
            className="group flex shrink-0 cursor-pointer items-center gap-2 pr-1 text-left"
          >
            <motion.span
              whileHover={{ rotate: [-4, 4, 0], scale: 1.06 }}
              transition={{ duration: 0.35 }}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 ring-1 ring-blue-100"
            >
              <BuildXBrandMark size={22} />
            </motion.span>
            <div className="hidden sm:block">
              <span className="font-display block text-[15px] font-extrabold tracking-tight text-slate-900">
                Build-X Mail
              </span>
            </div>
          </button>

          <span className="hidden h-5 w-px bg-slate-200 sm:inline-block" aria-hidden="true" />

          {/* Animated Sliding Pill Navigation (shadcn / Linear inspired) */}
          <nav
            aria-label="Mail Suite sections"
            className="bx-no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-slate-100/75 p-1"
          >
            {navTabs.map((item) => {
              const Icon = item.icon;
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTabOverride(item.id)}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                    isCurrent
                      ? "font-semibold text-[#0b57d0]"
                      : "font-medium text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {isCurrent && (
                    <motion.span
                      layoutId="bx-mail-suite-active-pill"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-xs ring-1 ring-slate-200/80"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                        isCurrent ? "scale-105 text-[#1a73e8]" : "text-slate-500"
                      }`}
                    />
                    <span className="whitespace-nowrap">{item.label}</span>
                    {typeof item.badge === "number" && (
                      <span
                        className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums ${
                          item.badgeTone === "primary"
                            ? "bg-[#1a73e8] text-white"
                            : isCurrent
                              ? "bg-[#e8f0fe] text-[#1967d2]"
                              : "bg-slate-200/80 text-slate-600"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls: Shortcuts Guide + Full-Screen Mode + Live Switcher */}
        <div className="flex items-center gap-2">
          {/* Keyboard Shortcuts Guide Popover (shadcn/ui) */}
          <Popover>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-label="Keyboard shortcuts"
                  title="Keyboard shortcuts"
                  className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-500 transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#1a73e8] sm:inline-flex"
                />
              }
            >
              <Keyboard className="h-3.5 w-3.5" />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 rounded-2xl p-3.5 shadow-xl">
              <p className="font-display text-xs font-bold text-slate-900">
                Mail Keyboard Shortcuts
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Navigate and reply faster across Build-X Mail
              </p>
              <div className="mt-3 space-y-2">
                {SHORTCUT_ITEMS.map((sc) => (
                  <div key={sc.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">{sc.label}</span>
                    <span className="flex items-center gap-1">
                      {sc.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {/* Full Screen Toggle Button */}
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            title={isFullscreen ? "Exit Full Screen (F or Esc)" : "Expand to Full Screen (F)"}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition ${
              isFullscreen
                ? "border-blue-300 bg-[#e8f0fe] text-[#0b57d0]"
                : "border-slate-200/90 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 hover:text-[#1a73e8]"
            }`}
          >
            <AnimatedFullscreenIcon expanded={isFullscreen} className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {isFullscreen ? "Exit Full Screen" : "Full Screen"}
            </span>
          </button>

          <GmailAccountSwitcher
            senders={liveSenders}
            activeSenderEmail={emailSettings.senderEmail}
            activeSenderName={emailSettings.senderName}
            vault={vault}
            liveConnected={liveConnected}
            addModalExternalTrigger={addAccountTriggerSeq}
            onScopeChange={(scope) => {
              setMailboxScope(scope);
              setTabOverride("mailbox");
            }}
            onSelectActiveSender={handleSelectActiveSender}
            onRefreshSenders={refreshSendersAndVault}
            onOpenSettingsTab={() => setTabOverride("senders")}
          />
        </div>
      </header>

      {/* Main Full-Bleed Mail Workspace Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === "mailbox" ? (
          <MailboxClientPanel
            senderName={emailSettings.senderName}
            senderEmail={emailSettings.senderEmail}
            activeSenderAvatarUrl={activeSenderProfile?.avatarUrl}
            composeTriggerSeq={composeTriggerSeq}
            mailboxScope={mailboxScope}
            senders={liveSenders}
            onScopeChange={setMailboxScope}
            onSelectActiveSender={handleSelectActiveSender}
            onRequestAddAccount={() => setAddAccountTriggerSeq((n) => n + 1)}
            onResetComposeTrigger={() => setComposeTriggerSeq(0)}
          />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bx-thin-scrollbar min-h-0 flex-1 overflow-y-auto bg-[#f8fafd] p-4 sm:p-6 lg:px-8"
            >
              <div className="mx-auto w-full max-w-[1600px]">
                {activeTab === "templates" && (
                  <EmailTemplatesPanel
                    senderName={emailSettings.senderName}
                    senderEmail={emailSettings.senderEmail}
                    onUseTemplate={handleUseTemplate}
                  />
                )}

                {activeTab === "single" && (
                  <SingleEmailPanel
                    senderName={emailSettings.senderName}
                    senderEmail={emailSettings.senderEmail}
                    smtpHost={emailSettings.smtpHost}
                    subject={singleDraft.subject}
                    body={singleDraft.body}
                    onSubjectChange={(value) =>
                      setSingleDraft((prev) => ({ ...prev, subject: value }))
                    }
                    onBodyChange={(value) => setSingleDraft((prev) => ({ ...prev, body: value }))}
                    appliedTemplateTitle={singleDraft.templateTitle}
                    onDismissTemplate={() =>
                      setSingleDraft((prev) => ({ ...prev, templateTitle: null }))
                    }
                  />
                )}

                {activeTab === "bulk" && (
                  <BulkEmailPanel
                    senderName={emailSettings.senderName}
                    senderEmail={emailSettings.senderEmail}
                    smtpHost={emailSettings.smtpHost}
                    subject={bulkDraft.subject}
                    body={bulkDraft.body}
                    onSubjectChange={(value) =>
                      setBulkDraft((prev) => ({ ...prev, subject: value }))
                    }
                    onBodyChange={(value) => setBulkDraft((prev) => ({ ...prev, body: value }))}
                    appliedTemplateTitle={bulkDraft.templateTitle}
                    onDismissTemplate={() =>
                      setBulkDraft((prev) => ({ ...prev, templateTitle: null }))
                    }
                  />
                )}

                {activeTab === "external-bulk" && (
                  <ExternalBulkEmailPanel
                    senderName={emailSettings.senderName}
                    senderEmail={emailSettings.senderEmail}
                    smtpHost={emailSettings.smtpHost}
                    subject={externalDraft.subject}
                    body={externalDraft.body}
                    onSubjectChange={(value) =>
                      setExternalDraft((prev) => ({ ...prev, subject: value }))
                    }
                    onBodyChange={(value) => setExternalDraft((prev) => ({ ...prev, body: value }))}
                    appliedTemplateTitle={externalDraft.templateTitle}
                    onDismissTemplate={() =>
                      setExternalDraft((prev) => ({ ...prev, templateTitle: null }))
                    }
                  />
                )}

                {activeTab === "senders" && (
                  <EmailSendersPanel
                    activeSenderEmail={emailSettings.senderEmail}
                    onSelectActiveSender={handleSelectActiveSender}
                    onSendersLoaded={setSenders}
                    onVaultLoaded={setVault}
                  />
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
