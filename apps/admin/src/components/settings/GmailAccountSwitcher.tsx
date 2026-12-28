"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  KeyRound,
  Lock,
  Send,
  Settings2,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input-primitives";
import { MailPlatformIcon, SenderAvatar } from "@/components/settings/MailPlatformBadges";
import { useBuildX } from "@/context/BuildXContext";
import type {
  EmailSenderIdentity,
  PublicProviderVault,
} from "@/components/settings/EmailSendersPanel";

export type MailboxAccountScope = "active" | "all";

const DEFAULT_DOMAIN = "buildxsvce.me";

export function GmailAccountSwitcher({
  senders,
  activeSenderEmail,
  activeSenderName,
  vault,
  liveConnected = true,
  addModalExternalTrigger = 0,
  onScopeChange,
  onSelectActiveSender,
  onRefreshSenders,
  onOpenSettingsTab,
}: {
  senders: EmailSenderIdentity[];
  activeSenderEmail: string;
  activeSenderName: string;
  vault: PublicProviderVault | null;
  liveConnected?: boolean;
  addModalExternalTrigger?: number;
  onScopeChange: (scope: MailboxAccountScope) => void;
  onSelectActiveSender: (sender: EmailSenderIdentity) => void | Promise<void>;
  onRefreshSenders: () => Promise<void>;
  onOpenSettingsTab: () => void;
}) {
  const { showToast, refreshMailboxFast } = useBuildX();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [uploadTargetEmail, setUploadTargetEmail] = useState<string>(activeSenderEmail);

  // Add / Sign-In to Sub-Mail Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [lastExternalTrigger, setLastExternalTrigger] = useState(addModalExternalTrigger);
  const [authMode, setAuthMode] = useState<"otp" | "password">("otp");
  const [prefix, setPrefix] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSentMsg, setOtpSentMsg] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [universalPassword, setUniversalPassword] = useState("");
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (addModalExternalTrigger > lastExternalTrigger) {
      setLastExternalTrigger(addModalExternalTrigger);
      setModalError(null);
      setOtpSentMsg(null);
      setAddModalOpen(true);
    }
  }, [addModalExternalTrigger, lastExternalTrigger]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPopoverOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [popoverOpen]);

  const activeSender =
    senders.find((s) => s.emailAddress.toLowerCase() === activeSenderEmail.toLowerCase()) ??
    senders[0] ??
    null;

  const targetEmailAddress = prefix.trim()
    ? prefix.includes("@")
      ? prefix.trim().toLowerCase()
      : `${prefix.trim().toLowerCase()}@${DEFAULT_DOMAIN}`
    : "";

  const triggerAvatarUpload = (email: string) => {
    setUploadTargetEmail(email);
    fileInputRef.current?.click();
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !uploadTargetEmail) return;
    setUploadingFor(uploadTargetEmail);
    try {
      const form = new FormData();
      form.append("emailAddress", uploadTargetEmail);
      form.append("file", file);
      const res = await fetch("/api/email/senders/avatar", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        showToast(data.error ?? "Failed to upload profile photo.");
        return;
      }
      showToast(`Profile photo updated for ${uploadTargetEmail}.`);
      await onRefreshSenders();
    } catch {
      showToast("Network error uploading photo.");
    } finally {
      setUploadingFor(null);
    }
  };

  const handleRequestOtp = async () => {
    if (!targetEmailAddress) {
      setModalError("Enter a sub-mail prefix first (e.g. events).");
      return;
    }
    setSendingOtp(true);
    setModalError(null);
    setOtpSentMsg(null);
    try {
      const res = await fetch("/api/email/senders/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailAddress: targetEmailAddress,
          displayName: displayName.trim() || undefined,
          purpose: "add_mail",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setModalError(data.error ?? "Unable to send OTP.");
        return;
      }
      setOtpSentMsg(
        data.message ?? `OTP sent to ${vault?.backupEmail ?? "adminbuildx@gmail.com"}.`,
      );
      showToast(data.message ?? "OTP dispatched to backup mailbox.");
    } catch {
      setModalError("Network error while requesting OTP.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubMailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmailAddress) {
      setModalError("Enter a sub-mail address.");
      return;
    }
    setSubmittingAuth(true);
    setModalError(null);
    try {
      const res = await fetch("/api/email/senders/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailAddress: targetEmailAddress,
          displayName: displayName.trim() || undefined,
          authMode,
          otp: authMode === "otp" ? otpCode.trim() : undefined,
          password: authMode === "password" ? universalPassword : undefined,
          createIfMissing: true,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        created?: boolean;
        recoveredHistoryCount?: number;
        historySummary?: { inboundCount: number; outboundCount: number; totalCount: number };
        sender?: EmailSenderIdentity;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.sender) {
        setModalError(data.error ?? "Verification failed.");
        return;
      }

      void onRefreshSenders();
      void onSelectActiveSender(data.sender);
      void refreshMailboxFast();
      onScopeChange("active");

      const histCount = data.historySummary?.totalCount ?? 0;
      const recNote =
        (data.recoveredHistoryCount ?? 0) > 0
          ? ` Recovered ${data.recoveredHistoryCount} catch-all email(s).`
          : "";
      showToast(
        `${data.created ? "Added & signed into" : "Signed into"} ${data.sender.emailAddress} (${histCount} history item(s)).${recNote}`,
      );
      setAddModalOpen(false);
      setPopoverOpen(false);
      setPrefix("");
      setDisplayName("");
      setOtpCode("");
      setUniversalPassword("");
      setOtpSentMsg(null);
    } catch {
      setModalError("Network error during sub-mail sign-in.");
    } finally {
      setSubmittingAuth(false);
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void handleAvatarSelected(e)}
      />

      <div ref={containerRef} className="relative flex items-center gap-2">
        {/* Live Stream + Routing Mode Pill */}
        <button
          type="button"
          onClick={onOpenSettingsTab}
          title="Live mail streaming active · Click to manage routing & API keys"
          className="hidden cursor-pointer items-center gap-2 rounded-full border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/50 md:inline-flex"
        >
          <span className="relative flex h-2 w-2">
            {liveConnected && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                liveConnected ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
          </span>
          <span className="font-semibold text-emerald-700">Live</span>
          {vault && (
            <>
              <span className="text-slate-300">·</span>
              <span className="text-slate-600">
                {vault.routingMode === "auto"
                  ? "Auto (Resend / Mai / Brave)"
                  : `Self · ${vault.providers[vault.activeProvider].label}`}
              </span>
            </>
          )}
        </button>

        {/* Google / Gmail-Style Profile Trigger */}
        <button
          type="button"
          onClick={() => setPopoverOpen((v) => !v)}
          aria-expanded={popoverOpen}
          className={`flex cursor-pointer items-center gap-2.5 rounded-full border py-1 pr-3 pl-1.5 text-left transition ${
            popoverOpen
              ? "border-blue-300 bg-[#e8f0fe]/70 ring-2 ring-blue-100"
              : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          <SenderAvatar
            name={activeSender?.displayName ?? activeSenderName}
            email={activeSender?.emailAddress ?? activeSenderEmail}
            avatarUrl={activeSender?.avatarUrl}
            size="sm"
          />
          <div className="hidden min-w-0 sm:block">
            <p className="max-w-[140px] truncate text-xs leading-tight font-semibold text-slate-900">
              {activeSender?.displayName ?? activeSenderName}
            </p>
            <p className="max-w-[165px] truncate font-mono text-[10px] text-slate-500">
              {activeSender?.emailAddress ?? activeSenderEmail}
            </p>
          </div>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
              popoverOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* Google / Gmail Style Account Switcher Popover */}
        {popoverOpen && (
          <div className="absolute top-full right-0 z-50 mt-2 w-[348px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-3xl border border-slate-200/90 bg-[#e9eef6] p-3 shadow-2xl">
            {/* Active Profile Card */}
            <div className="relative flex flex-col items-center rounded-2xl bg-white px-4 py-5 text-center shadow-xs">
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                className="absolute top-3 right-3 cursor-pointer rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close account switcher"
              >
                <X className="h-4 w-4" />
              </button>

              <p className="font-mono text-[11px] font-medium text-slate-500">
                {activeSender?.emailAddress ?? activeSenderEmail}
              </p>

              <div className="relative mt-3">
                <SenderAvatar
                  name={activeSender?.displayName ?? activeSenderName}
                  email={activeSender?.emailAddress ?? activeSenderEmail}
                  avatarUrl={activeSender?.avatarUrl}
                  size="xl"
                />
                <button
                  type="button"
                  disabled={Boolean(uploadingFor)}
                  onClick={() =>
                    triggerAvatarUpload(activeSender?.emailAddress ?? activeSenderEmail)
                  }
                  title="Update profile photo"
                  className="absolute right-0 bottom-0 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-blue-50 hover:text-[#1a73e8]"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
              </div>

              <h4 className="font-display mt-2.5 text-base font-semibold text-slate-900">
                Hi, {activeSender?.displayName ?? activeSenderName}
              </h4>

              <div className="mt-2 flex items-center gap-2 text-[11px]">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-[#1a73e8]">
                  {activeSender?.inboundCount ?? 0} Received
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                  {activeSender?.outboundCount ?? 0} Sent
                </span>
              </div>

              <div className="mt-3.5 flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    triggerAvatarUpload(activeSender?.emailAddress ?? activeSenderEmail)
                  }
                  className="h-8 rounded-full border-slate-300 bg-white px-3.5 text-xs font-medium"
                >
                  <Camera className="mr-1.5 h-3.5 w-3.5" />
                  {uploadingFor ? "Uploading…" : "Photo"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPopoverOpen(false);
                    onOpenSettingsTab();
                  }}
                  className="h-8 rounded-full border-slate-300 bg-white px-3.5 text-xs font-medium"
                >
                  <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                  Providers &amp; Keys
                </Button>
              </div>
            </div>

            {/* Other Sub-Mail Accounts List */}
            <div className="mt-2.5 overflow-hidden rounded-2xl bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2 text-[11px] font-semibold text-slate-500">
                <span>Switch BuildX Account</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 tabular-nums">
                  {senders.length}
                </span>
              </div>
              <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
                {senders.map((s) => {
                  const isCurrent =
                    s.emailAddress.toLowerCase() === activeSenderEmail.toLowerCase();
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!s.isEnabled}
                      onClick={() => {
                        setPopoverOpen(false);
                        onScopeChange("active");
                        if (!isCurrent) void onSelectActiveSender(s);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition ${
                        isCurrent
                          ? "bg-[#e8f0fe]/60"
                          : s.isEnabled
                            ? "hover:bg-slate-50"
                            : "cursor-not-allowed opacity-45"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SenderAvatar
                          name={s.displayName}
                          email={s.emailAddress}
                          avatarUrl={s.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {s.displayName}
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-500">
                            {s.emailAddress}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {(s.unreadCount ?? 0) > 0 ? (
                          <span className="rounded-full bg-[#1a73e8] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                            {s.unreadCount}
                          </span>
                        ) : (s.totalHistoryCount ?? 0) > 0 ? (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
                            {s.totalHistoryCount}
                          </span>
                        ) : null}
                        {isCurrent && <Check className="h-4 w-4 text-[#1a73e8]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  setModalError(null);
                  setOtpSentMsg(null);
                  setAddModalOpen(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 border-t border-slate-100 px-3.5 py-3 text-xs font-semibold text-[#1a73e8] transition hover:bg-blue-50/70"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100/80 text-[#1a73e8]">
                  <UserPlus className="h-3.5 w-3.5" />
                </span>
                Add or Sign In to Account
              </button>
            </div>

            {/* Footer Mail Platform Ecosystem Icons */}
            <div className="mt-2 flex items-center justify-center gap-2 pt-1 text-[10px] text-slate-500">
              <span>Backup mirror: {vault?.backupEmail ?? "adminbuildx@gmail.com"}</span>
              <MailPlatformIcon platform="gmail" className="h-3.5 w-3.5" />
              <MailPlatformIcon platform="buildx" className="h-3.5 w-3.5" />
            </div>
          </div>
        )}
      </div>

      {/* Add / Login Sub-Mail Account Modal (OTP to adminbuildx@gmail.com OR Universal Password) */}
      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-[#1a73e8]" />
              Add or Sign In to BuildX Mail Account
            </DialogTitle>
            <DialogDescription className="text-xs">
              Verify with a 6-digit OTP sent to{" "}
              <span className="font-mono font-semibold text-slate-800">
                {vault?.backupEmail ?? "adminbuildx@gmail.com"}
              </span>{" "}
              or sign in immediately with your Universal Password.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubMailAuth} className="space-y-4">
            {modalError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {modalError}
              </div>
            )}
            {otpSentMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {otpSentMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="modal-submail-prefix" className="text-xs">
                Account Address
              </Label>
              <div className="flex h-9 overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-blue-500">
                <input
                  id="modal-submail-prefix"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="events (or full email)"
                  required
                  className="min-w-0 flex-1 px-3 font-mono text-xs text-slate-900 focus:outline-none"
                />
                {!prefix.includes("@") && (
                  <span className="flex items-center border-l border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-500">
                    @{DEFAULT_DOMAIN}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modal-submail-name" className="text-xs">
                Display Name (optional for existing accounts)
              </Label>
              <Input
                id="modal-submail-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. BuildX Placements Desk"
                className="text-xs"
              />
            </div>

            {/* Auth Method Toggle: OTP vs Universal Password */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("otp");
                  setModalError(null);
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                  authMode === "otp"
                    ? "bg-white text-[#1a73e8] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Send className="h-3.5 w-3.5" />
                OTP to Backup Mail
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("password");
                  setModalError(null);
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                  authMode === "password"
                    ? "bg-white text-[#1a73e8] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Universal Password
              </button>
            </div>

            {authMode === "otp" ? (
              <div className="space-y-2.5 rounded-xl border border-blue-100 bg-blue-50/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600">
                    Step 1: Send 6-digit OTP to{" "}
                    <strong className="font-mono text-slate-800">
                      {vault?.backupEmail ?? "adminbuildx@gmail.com"}
                    </strong>
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sendingOtp || !targetEmailAddress}
                    onClick={() => void handleRequestOtp()}
                    className="h-7 shrink-0 bg-white text-[11px]"
                  >
                    {sendingOtp ? "Sending…" : "Send OTP"}
                  </Button>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="modal-otp-code" className="text-[11px]">
                    Step 2: Enter 6-Digit OTP
                  </Label>
                  <Input
                    id="modal-otp-code"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    required
                    className="bg-white font-mono text-sm tracking-widest"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <Label htmlFor="modal-universal-pass" className="flex items-center gap-1.5 text-xs">
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                  Universal Password (No OTP Required)
                </Label>
                <Input
                  id="modal-universal-pass"
                  type="password"
                  value={universalPassword}
                  onChange={(e) => setUniversalPassword(e.target.value)}
                  placeholder="Enter universal mail password"
                  required
                  className="bg-white text-xs"
                />
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submittingAuth} className="text-xs">
                {submittingAuth ? "Verifying…" : "Verify & Open Mailbox"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
