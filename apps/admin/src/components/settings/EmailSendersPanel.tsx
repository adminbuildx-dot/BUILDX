"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  Check,
  Cloud,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input-primitives";
import {
  BuildXBrandMark,
  MailPlatformIcon,
  SenderAvatar,
} from "@/components/settings/MailPlatformBadges";
import {
  AnimatedSendIcon,
  AnimatedSparklesIcon,
  AnimatedTrashIcon,
  AnimatedVaultLockIcon,
} from "@/components/settings/AnimatedMailIcons";
import { useBuildX } from "@/context/BuildXContext";

export interface EmailSenderIdentity {
  id: string;
  emailAddress: string;
  displayName: string;
  isSystem: boolean;
  isEnabled: boolean;
  avatarUrl?: string | null;
  inboundCount?: number;
  outboundCount?: number;
  unreadCount?: number;
  totalHistoryCount?: number;
  lastActivityAt?: string | null;
  createdAt: string;
}

export type MailProviderId = "resend" | "mai" | "brave";
export type MailRoutingMode = "auto" | "self";

export interface PublicProviderVault {
  hasPin: boolean;
  backupEmail: string;
  mirrorOutbound: boolean;
  catchAllEnabled: boolean;
  routingMode: MailRoutingMode;
  activeProvider: MailProviderId;
  priorityOrder: MailProviderId[];
  providers: {
    resend: {
      label: "Resend";
      enabled: boolean;
      configured: boolean;
      maskedKey: string;
      source: "vault" | "env" | "none";
    };
    mai: {
      label: "Mai";
      enabled: boolean;
      configured: boolean;
      maskedKey: string;
      maskedSecret: string;
      source: "vault" | "env" | "none";
    };
    brave: {
      label: "Brave";
      enabled: boolean;
      configured: boolean;
      maskedKey: string;
      source: "vault" | "env" | "none";
    };
  };
  updatedAt: string;
}

const DEFAULT_DOMAIN = "buildxsvce.me";

const QUICK_PREFIXES = [
  { prefix: "support", displayName: "BuildX Support" },
  { prefix: "events", displayName: "BuildX Events Desk" },
  { prefix: "certificates", displayName: "BuildX Certificates" },
  { prefix: "gdg", displayName: "GDG on Campus SVCE" },
  { prefix: "csm", displayName: "CSM Department · BuildX" },
  { prefix: "admin", displayName: "BuildX Admin" },
];

const PROVIDER_META: Record<MailProviderId, { name: string; tagline: string; badgeClass: string }> =
  {
    resend: {
      name: "Resend",
      tagline: "Primary transactional delivery API",
      badgeClass: "bg-slate-900 text-white",
    },
    mai: {
      name: "Mai",
      tagline: "High-volume campaign & failover engine",
      badgeClass: "bg-indigo-600 text-white",
    },
    brave: {
      name: "Brave",
      tagline: "Secondary transactional & relay engine",
      badgeClass: "bg-emerald-600 text-white",
    },
  };

export function EmailSendersPanel({
  activeSenderEmail,
  onSelectActiveSender,
  onSendersLoaded,
  onVaultLoaded,
  onCatchAllCountLoaded,
}: {
  activeSenderEmail: string;
  onSelectActiveSender: (sender: EmailSenderIdentity) => void | Promise<void>;
  onSendersLoaded?: (senders: EmailSenderIdentity[]) => void;
  onVaultLoaded?: (vault: PublicProviderVault) => void;
  onCatchAllCountLoaded?: (count: number) => void;
}) {
  const { showToast, refreshState } = useBuildX();

  // Sub-mails state
  const [senders, setSenders] = useState<EmailSenderIdentity[]>([]);
  const [loadingSenders, setLoadingSenders] = useState(true);
  const [savingSender, setSavingSender] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [customFullEmail, setCustomFullEmail] = useState(false);
  const [addAuthMode, setAddAuthMode] = useState<"otp" | "password">("otp");
  const [addOtp, setAddOtp] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [testRecipient, setTestRecipient] = useState("");
  const [testingKey, setTestingKey] = useState<string | null>(null);

  // Avatar upload
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [avatarTarget, setAvatarTarget] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState<string | null>(null);

  // Provider Vault & PIN state
  const [vault, setVault] = useState<PublicProviderVault | null>(null);
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [changingPin, setChangingPin] = useState(false);
  const [newPinInput, setNewPinInput] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [savingVault, setSavingVault] = useState(false);

  // Key inputs (only active when unlocked)
  const [resendKeyInput, setResendKeyInput] = useState("");
  const [maiKeyInput, setMaiKeyInput] = useState("");
  const [maiSecretInput, setMaiSecretInput] = useState("");
  const [braveKeyInput, setBraveKeyInput] = useState("");

  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoadingSenders(true);
    setError(null);
    try {
      const [sRes, vRes] = await Promise.all([
        fetch("/api/email/senders", { cache: "no-store" }),
        fetch("/api/email/providers", { cache: "no-store" }),
      ]);
      const sData = (await sRes.json()) as {
        senders?: EmailSenderIdentity[];
        catchAllCount?: number;
        error?: string;
      };
      const vData = (await vRes.json()) as { vault?: PublicProviderVault; error?: string };
      const list = sData.senders ?? [];
      setSenders(list);
      onSendersLoaded?.(list);
      if (typeof sData.catchAllCount === "number") {
        onCatchAllCountLoaded?.(sData.catchAllCount);
      }
      if (vData.vault) {
        setVault(vData.vault);
        onVaultLoaded?.(vData.vault);
      }
    } catch {
      setError("Unable to load sub-mail identities and provider vault.");
    } finally {
      setLoadingSenders(false);
    }
  }, [onSendersLoaded, onVaultLoaded, onCatchAllCountLoaded]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const resolvedEmailAddress = customFullEmail
    ? prefix.trim().toLowerCase()
    : prefix.trim()
      ? `${prefix.trim().toLowerCase().replace(/@.*$/, "")}@${DEFAULT_DOMAIN}`
      : "";

  const handleRequestOtp = async () => {
    if (!resolvedEmailAddress) {
      setError("Enter a sub-mail name before requesting an OTP.");
      return;
    }
    setSendingOtp(true);
    setError(null);
    setOtpHint(null);
    try {
      const res = await fetch("/api/email/senders/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailAddress: resolvedEmailAddress,
          displayName: displayName.trim() || undefined,
          purpose: "add_mail",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Failed to send OTP.");
        return;
      }
      setOtpHint(data.message ?? `OTP sent to ${vault?.backupEmail ?? "adminbuildx@gmail.com"}.`);
      showToast(data.message ?? "OTP dispatched to backup mailbox.");
    } catch {
      setError("Network error sending OTP.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleAddSubMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedEmailAddress) return;
    setSavingSender(true);
    setError(null);
    try {
      const res = await fetch("/api/email/senders/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          emailAddress: resolvedEmailAddress,
          authMode: addAuthMode,
          otp: addAuthMode === "otp" ? addOtp.trim() : undefined,
          password: addAuthMode === "password" ? addPassword : undefined,
          createIfMissing: true,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sender?: EmailSenderIdentity;
        recoveredHistoryCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Verification failed.");
        return;
      }
      setDisplayName("");
      setPrefix("");
      setAddOtp("");
      setAddPassword("");
      setOtpHint(null);
      const rec =
        (data.recoveredHistoryCount ?? 0) > 0
          ? ` (${data.recoveredHistoryCount} past catch-all mail(s) recovered!)`
          : "";
      showToast(`Verified & activated ${data.sender?.emailAddress ?? resolvedEmailAddress}.${rec}`);
      await loadAll();
      await refreshState();
    } catch {
      setError("Network error while adding sub-mail.");
    } finally {
      setSavingSender(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !avatarTarget) return;
    setUploadingAvatar(avatarTarget);
    try {
      const form = new FormData();
      form.append("emailAddress", avatarTarget);
      form.append("file", file);
      const res = await fetch("/api/email/senders/avatar", { method: "POST", body: form });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Failed to upload avatar photo.");
        return;
      }
      showToast(`Updated profile photo for ${avatarTarget}.`);
      await loadAll();
    } catch {
      setError("Network error uploading avatar.");
    } finally {
      setUploadingAvatar(null);
    }
  };

  const handleToggleSender = async (sender: EmailSenderIdentity) => {
    const res = await fetch(`/api/email/senders/${sender.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled: !sender.isEnabled }),
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "Unable to update sub-mail.");
      return;
    }
    showToast(`${sender.emailAddress} ${sender.isEnabled ? "disabled" : "enabled"}.`);
    await loadAll();
  };

  const handleDeleteSender = async (sender: EmailSenderIdentity) => {
    const res = await fetch(`/api/email/senders/${sender.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "Unable to delete sub-mail.");
      return;
    }
    showToast(`Removed ${sender.emailAddress}.`);
    await loadAll();
  };

  const handleTestSend = async (opts: {
    key: string;
    senderName?: string;
    senderEmail?: string;
    provider?: MailProviderId;
  }) => {
    setTestingKey(opts.key);
    setError(null);
    try {
      const res = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: opts.senderName,
          senderEmail: opts.senderEmail ?? activeSenderEmail,
          targetEmail: testRecipient.trim() || undefined,
          provider: opts.provider,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (data.ok) {
        showToast(data.message ?? "Test email delivered.");
      } else {
        setError(data.message ?? data.error ?? "Test delivery failed.");
      }
    } catch {
      setError("Failed to send test email.");
    } finally {
      setTestingKey(null);
    }
  };

  const handlePinAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinLoading(true);
    setError(null);
    try {
      if (!vault?.hasPin) {
        if (pinInput.trim() !== confirmPinInput.trim()) {
          setError("PINs do not match.");
          return;
        }
        const res = await fetch("/api/email/providers/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set", newPin: pinInput.trim() }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Unable to set Security PIN.");
          return;
        }
        setUnlockedPin(pinInput.trim());
        setPinInput("");
        setConfirmPinInput("");
        showToast("Security PIN created and API key vault unlocked.");
        await loadAll();
        return;
      }

      const res = await fetch("/api/email/providers/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: pinInput.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Incorrect Security PIN.");
        return;
      }
      setUnlockedPin(pinInput.trim());
      setPinInput("");
      showToast("Vault unlocked. You can now update API keys.");
    } catch {
      setError("PIN verification failed.");
    } finally {
      setPinLoading(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockedPin) return;
    setPinLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/email/providers/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change",
          currentPin: unlockedPin,
          newPin: newPinInput.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Unable to change Security PIN.");
        return;
      }
      setUnlockedPin(newPinInput.trim());
      setNewPinInput("");
      setChangingPin(false);
      showToast("Security PIN updated.");
    } catch {
      setError("Failed to update PIN.");
    } finally {
      setPinLoading(false);
    }
  };

  const patchVault = async (payload: Record<string, unknown>, successMsg: string) => {
    setSavingVault(true);
    setError(null);
    try {
      const res = await fetch("/api/email/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { vault?: PublicProviderVault; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save settings.");
        return false;
      }
      if (data.vault) {
        setVault(data.vault);
        onVaultLoaded?.(data.vault);
      }
      showToast(successMsg);
      return true;
    } catch {
      setError("Network error saving settings.");
      return false;
    } finally {
      setSavingVault(false);
    }
  };

  const handleSaveProviderKeys = async (providerId: MailProviderId) => {
    if (!unlockedPin) {
      setError("Unlock the vault with your Security PIN first.");
      return;
    }
    if (providerId === "resend") {
      if (!resendKeyInput.trim()) return;
      const ok = await patchVault(
        {
          pin: unlockedPin,
          providers: { resend: { apiKey: resendKeyInput.trim(), enabled: true } },
        },
        "Resend API key saved securely.",
      );
      if (ok) setResendKeyInput("");
    } else if (providerId === "mai") {
      if (!maiKeyInput.trim() || !maiSecretInput.trim()) {
        setError("Enter both Mai Public Key and Mai Secret Key.");
        return;
      }
      const ok = await patchVault(
        {
          pin: unlockedPin,
          providers: {
            mai: { apiKey: maiKeyInput.trim(), secretKey: maiSecretInput.trim(), enabled: true },
          },
        },
        "Mai API keys saved securely.",
      );
      if (ok) {
        setMaiKeyInput("");
        setMaiSecretInput("");
      }
    } else if (providerId === "brave") {
      if (!braveKeyInput.trim()) return;
      const ok = await patchVault(
        { pin: unlockedPin, providers: { brave: { apiKey: braveKeyInput.trim(), enabled: true } } },
        "Brave API key saved securely.",
      );
      if (ok) setBraveKeyInput("");
    }
  };

  return (
    <div className="space-y-7">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void handleAvatarChange(e)}
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* ==================== SECTION 1: CLOUDFLARE ROUTING, CATCH-ALL & BACKUP ==================== */}
      <Card className="border-blue-200/80 bg-gradient-to-r from-[#f8faff] via-white to-[#eef5ff]/70 shadow-xs">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-2xs ring-1 ring-blue-100">
                <BuildXBrandMark size={26} />
              </span>
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Build-X Cloudflare Inbound Routing, Catch-All &amp; Backup Mirror
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Every inbound &amp; outbound email across{" "}
                  <span className="font-mono font-semibold text-slate-800">*@{DEFAULT_DOMAIN}</span>{" "}
                  is backed up to{" "}
                  <span className="font-mono font-semibold text-[#1d4ed8]">
                    {vault?.backupEmail ?? "adminbuildx@gmail.com"}
                  </span>
                  . Non-existent addresses automatically route to Catch-All.
                </p>
              </div>
            </div>

            {/* External Mail Platform Icons */}
            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5">
              <MailPlatformIcon platform="buildx" className="h-5 w-5" />
              <MailPlatformIcon platform="gmail" className="h-5 w-5" />
              <MailPlatformIcon platform="outlook" className="h-5 w-5" />
              <MailPlatformIcon platform="yahoo" className="h-5 w-5" />
              <MailPlatformIcon platform="icloud" className="h-5 w-5" />
              <MailPlatformIcon platform="svce" className="h-5 w-5" />
            </div>
          </div>

          {vault && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-slate-900">
                  Duplicate Backup Copy →{" "}
                  <span className="font-mono text-[#1d4ed8]">{vault.backupEmail}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Inbound mail to existing accounts goes to both Dashboard Inbox &amp; Gmail;
                  non-existent addresses go only to Gmail. Outbound mirror toggle:
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={vault.mirrorOutbound ? "default" : "outline"}
                disabled={savingVault}
                onClick={() =>
                  void patchVault(
                    { mirrorOutbound: !vault.mirrorOutbound },
                    `Outbound backup mirror ${vault.mirrorOutbound ? "paused" : "enabled"}.`,
                  )
                }
                className="h-7 shrink-0 text-[11px]"
              >
                Outbound Backup: {vault.mirrorOutbound ? "ON" : "OFF"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ==================== SECTION 2: SUB-MAIL PROFILES & USAGE ==================== */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Sub-Mail Accounts, Profile Photos &amp; Usage History
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Add verified sub-mail accounts using OTP (sent to{" "}
              <span className="font-mono">{vault?.backupEmail ?? "adminbuildx@gmail.com"}</span>) or
              your Universal Password. Update profile photos and inspect inbound/outbound usage.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="Test recipient email (optional)"
              className="h-8 w-56 text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadAll()}
              disabled={loadingSenders}
              className="h-8 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSenders ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Add / Verify Sub-Mail Builder (OTP or Universal Password) */}
        <Card className="border-slate-200/90 bg-slate-50/70 shadow-none">
          <CardContent className="space-y-3.5 p-4">
            <form onSubmit={handleAddSubMail} className="space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label
                    htmlFor="submail-display"
                    className="text-[11px] font-semibold text-slate-700"
                  >
                    Profile Display Name
                  </Label>
                  <Input
                    id="submail-display"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. BuildX Placements Desk"
                    required
                    className="h-9 bg-white text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="submail-prefix"
                      className="text-[11px] font-semibold text-slate-700"
                    >
                      {customFullEmail ? "Full Email Address" : "Sub-Mail Name"}
                    </Label>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomFullEmail((v) => !v);
                        setPrefix("");
                      }}
                      className="text-[11px] font-medium text-[#1a73e8] hover:underline"
                    >
                      {customFullEmail ? `Use @${DEFAULT_DOMAIN}` : "Custom domain?"}
                    </button>
                  </div>
                  {customFullEmail ? (
                    <Input
                      id="submail-prefix"
                      type="email"
                      value={prefix}
                      onChange={(e) => setPrefix(e.target.value)}
                      placeholder="name@yourdomain.me"
                      required
                      className="h-9 bg-white font-mono text-xs"
                    />
                  ) : (
                    <div className="flex h-9 overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-blue-500">
                      <input
                        id="submail-prefix"
                        value={prefix}
                        onChange={(e) => setPrefix(e.target.value)}
                        placeholder="placements"
                        required
                        className="min-w-0 flex-1 px-3 font-mono text-xs text-slate-900 focus:outline-none"
                      />
                      <span className="flex items-center border-l border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-500">
                        @{DEFAULT_DOMAIN}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setAddAuthMode("otp")}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      addAuthMode === "otp" ? "bg-white text-[#1a73e8] shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Verify via OTP (to backup Gmail)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddAuthMode("password")}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      addAuthMode === "password"
                        ? "bg-white text-[#1a73e8] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Universal Password (No OTP)
                  </button>
                </div>

                {addAuthMode === "otp" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={sendingOtp || !resolvedEmailAddress}
                      onClick={() => void handleRequestOtp()}
                      className="h-8 text-xs"
                    >
                      {sendingOtp ? "Sending OTP…" : "Send OTP to Backup Mail"}
                    </Button>
                    <Input
                      inputMode="numeric"
                      maxLength={6}
                      value={addOtp}
                      onChange={(e) => setAddOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="6-digit OTP"
                      required
                      className="h-8 w-28 font-mono text-xs tracking-widest"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingSender}
                      className="h-8 gap-1 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {savingSender ? "Verifying…" : "Verify & Add"}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="password"
                      value={addPassword}
                      onChange={(e) => setAddPassword(e.target.value)}
                      placeholder="Universal mail password"
                      required
                      className="h-8 w-48 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingSender}
                      className="h-8 gap-1 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {savingSender ? "Verifying…" : "Add & Unlock"}
                    </Button>
                  </div>
                )}
              </div>

              {otpHint && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-700">
                  {otpHint}
                </p>
              )}
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500">Quick fill:</span>
              {QUICK_PREFIXES.map((item) => (
                <button
                  key={item.prefix}
                  type="button"
                  onClick={() => {
                    setCustomFullEmail(false);
                    setDisplayName(item.displayName);
                    setPrefix(item.prefix);
                  }}
                  className="rounded-full border border-blue-200/80 bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#1d4ed8] transition hover:bg-blue-50"
                >
                  {item.prefix}@
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Sub-Mail Profile Cards Grid (with Photos & Usage Stats) */}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {senders.map((sender) => {
            const isActive = sender.emailAddress.toLowerCase() === activeSenderEmail.toLowerCase();
            return (
              <div
                key={sender.id}
                onClick={() => {
                  if (!isActive && sender.isEnabled) void onSelectActiveSender(sender);
                }}
                className={`group relative flex flex-col justify-between gap-3 rounded-2xl border p-4 transition ${
                  isActive
                    ? "border-[#1a73e8] bg-[#eef5ff]/60 ring-1 ring-[#1a73e8]/30"
                    : sender.isEnabled
                      ? "cursor-pointer border-slate-200/90 bg-white hover:border-blue-300"
                      : "border-slate-200/60 bg-slate-50/70 opacity-70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="relative"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAvatarTarget(sender.emailAddress);
                        fileRef.current?.click();
                      }}
                    >
                      <SenderAvatar
                        name={sender.displayName}
                        email={sender.emailAddress}
                        avatarUrl={sender.avatarUrl}
                        size="lg"
                      />
                      <button
                        type="button"
                        title="Update profile photo"
                        disabled={uploadingAvatar === sender.emailAddress}
                        className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-blue-50 hover:text-[#1a73e8]"
                      >
                        <Camera className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {sender.displayName}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-600">
                        {sender.emailAddress}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-2 py-0.5 font-medium text-[#1d4ed8]">
                          <ArrowDownLeft className="h-2.5 w-2.5" />
                          {sender.inboundCount ?? 0} in
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                          <ArrowUpRight className="h-2.5 w-2.5" />
                          {sender.outboundCount ?? 0} out
                        </span>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isActive
                        ? "bg-[#1a73e8] text-white"
                        : sender.isEnabled
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isActive && <Check className="h-2.5 w-2.5" />}
                    {isActive ? "Active" : sender.isEnabled ? "Ready" : "Disabled"}
                  </span>
                </div>

                <div
                  className="flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isActive && sender.isEnabled && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void onSelectActiveSender(sender)}
                      className="h-7 text-[11px]"
                    >
                      Switch Account
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={testingKey === sender.id || !sender.isEnabled}
                    onClick={() =>
                      void handleTestSend({
                        key: sender.id,
                        senderName: sender.displayName,
                        senderEmail: sender.emailAddress,
                      })
                    }
                    className="h-7 gap-1 text-[11px]"
                  >
                    <AnimatedSendIcon sending={testingKey === sender.id} className="h-3 w-3" />
                    {testingKey === sender.id ? "Sending…" : "Test"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleToggleSender(sender)}
                    className="h-7 text-[11px] text-slate-600"
                  >
                    {sender.isEnabled ? "Disable" : "Enable"}
                  </Button>
                  {!sender.isSystem && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDeleteSender(sender)}
                      className="h-7 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Delete ${sender.emailAddress}`}
                    >
                      <AnimatedTrashIcon />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ==================== SECTION 3: DELIVERY PROVIDERS & PIN VAULT ==================== */}
      <div className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Delivery Providers &amp; Routing Engine
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Choose between <strong>Auto</strong> (automatic failover across active providers) or{" "}
              <strong>Self</strong> (send strictly through one chosen provider). API keys are
              protected by a Security PIN.
            </p>
          </div>

          {vault && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                disabled={savingVault}
                onClick={() =>
                  void patchVault({ routingMode: "auto" }, "Switched mail routing to Auto mode.")
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  vault.routingMode === "auto"
                    ? "bg-white text-[#1a73e8] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <AnimatedSparklesIcon className="h-3.5 w-3.5" />
                Auto Mode
              </button>
              <button
                type="button"
                disabled={savingVault}
                onClick={() =>
                  void patchVault({ routingMode: "self" }, "Switched mail routing to Self mode.")
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  vault.routingMode === "self"
                    ? "bg-white text-[#1a73e8] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                Self Mode
              </button>
            </div>
          )}
        </div>

        {/* Security PIN Lock / Unlock Bar */}
        <Card className="border-slate-200/90 bg-slate-50/80 shadow-none">
          <CardContent className="p-4">
            {unlockedPin ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                    <AnimatedVaultLockIcon unlocked className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-semibold text-emerald-800">API Key Vault Unlocked</p>
                    <p className="text-[11px] text-slate-500">
                      You can now add or update Resend, Mai, and Brave API keys below.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {changingPin ? (
                    <form onSubmit={handleChangePin} className="flex items-center gap-2">
                      <Input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={newPinInput}
                        onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ""))}
                        placeholder="New 4–8 digit PIN"
                        required
                        className="h-8 w-36 bg-white font-mono text-xs"
                      />
                      <Button type="submit" size="sm" disabled={pinLoading} className="h-8 text-xs">
                        Save PIN
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setChangingPin(false)}
                        className="h-8 text-xs"
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setChangingPin(true)}
                      className="h-8 gap-1.5 bg-white text-xs"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Change PIN
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setUnlockedPin(null);
                      setChangingPin(false);
                      showToast("API Key Vault locked.");
                    }}
                    className="h-8 gap-1.5 bg-white text-xs"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Lock Vault
                  </Button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handlePinAction}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                    <AnimatedVaultLockIcon unlocked={false} className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      {vault?.hasPin
                        ? "API Keys Locked — Enter Security PIN to Edit"
                        : "Set a Security PIN to Protect Provider API Keys"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {vault?.hasPin
                        ? "Enter your 4–8 digit PIN to add or replace Resend, Mai, or Brave keys."
                        : "Create a 4–8 digit PIN once; it will be required for every future API key update."}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                    placeholder={vault?.hasPin ? "Enter PIN" : "Create 4–8 digit PIN"}
                    required
                    className="h-8 w-36 bg-white font-mono text-xs"
                  />
                  {!vault?.hasPin && (
                    <Input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={confirmPinInput}
                      onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ""))}
                      placeholder="Confirm PIN"
                      required
                      className="h-8 w-32 bg-white font-mono text-xs"
                    />
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    disabled={pinLoading}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {pinLoading ? "Checking…" : vault?.hasPin ? "Unlock Keys" : "Set PIN & Unlock"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* 3 Provider Cards: Resend, Mai, Brave */}
        {vault && (
          <div className="grid gap-4 lg:grid-cols-3">
            {(["resend", "mai", "brave"] as MailProviderId[]).map((id) => {
              const meta = PROVIDER_META[id];
              const info = vault.providers[id];
              const isSelectedSelf = vault.routingMode === "self" && vault.activeProvider === id;

              return (
                <Card
                  key={id}
                  className={`flex flex-col justify-between transition ${
                    isSelectedSelf
                      ? "border-[#1a73e8] bg-[#f8faff] ring-1 ring-[#1a73e8]/30"
                      : "border-slate-200/90 bg-white"
                  }`}
                >
                  <CardContent className="space-y-4 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide ${meta.badgeClass}`}
                          >
                            {meta.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              info.configured && info.enabled
                                ? "bg-emerald-50 text-emerald-700"
                                : info.configured
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {info.configured
                              ? info.enabled
                                ? "Connected"
                                : "Paused"
                              : "Not Configured"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-500">{meta.tagline}</p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">API Key</span>
                        <span className="font-mono text-slate-700">
                          {info.maskedKey || "Not set"}
                        </span>
                      </div>
                      {id === "mai" && (
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-slate-500">Secret Key</span>
                          <span className="font-mono text-slate-700">
                            {vault.providers.mai.maskedSecret || "Not set"}
                          </span>
                        </div>
                      )}
                    </div>

                    {unlockedPin && (
                      <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50/40 p-2.5">
                        {id === "resend" && (
                          <Input
                            type="password"
                            value={resendKeyInput}
                            onChange={(e) => setResendKeyInput(e.target.value)}
                            placeholder="Enter new Resend API Key"
                            className="h-8 bg-white font-mono text-xs"
                          />
                        )}
                        {id === "mai" && (
                          <>
                            <Input
                              type="password"
                              value={maiKeyInput}
                              onChange={(e) => setMaiKeyInput(e.target.value)}
                              placeholder="Enter Mai Public Key"
                              className="h-8 bg-white font-mono text-xs"
                            />
                            <Input
                              type="password"
                              value={maiSecretInput}
                              onChange={(e) => setMaiSecretInput(e.target.value)}
                              placeholder="Enter Mai Secret Key"
                              className="h-8 bg-white font-mono text-xs"
                            />
                          </>
                        )}
                        {id === "brave" && (
                          <Input
                            type="password"
                            value={braveKeyInput}
                            onChange={(e) => setBraveKeyInput(e.target.value)}
                            placeholder="Enter new Brave API Key"
                            className="h-8 bg-white font-mono text-xs"
                          />
                        )}
                        <Button
                          type="button"
                          size="sm"
                          disabled={savingVault}
                          onClick={() => void handleSaveProviderKeys(id)}
                          className="h-7 w-full text-[11px]"
                        >
                          Save {meta.name} Key
                        </Button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-3">
                      {vault.routingMode === "self" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant={isSelectedSelf ? "default" : "outline"}
                          disabled={savingVault || !info.configured}
                          onClick={() =>
                            void patchVault(
                              { routingMode: "self", activeProvider: id },
                              `Self mode set to ${meta.name}.`,
                            )
                          }
                          className="h-7 text-[11px]"
                        >
                          {isSelectedSelf ? "Selected" : `Use ${meta.name}`}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={savingVault}
                          onClick={() =>
                            void patchVault(
                              { providers: { [id]: { enabled: !info.enabled } } },
                              `${meta.name} ${info.enabled ? "paused" : "enabled"} in Auto mode.`,
                            )
                          }
                          className="h-7 text-[11px]"
                        >
                          {info.enabled ? "Pause in Auto" : "Enable in Auto"}
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={testingKey === `prov-${id}` || !info.configured}
                        onClick={() =>
                          void handleTestSend({
                            key: `prov-${id}`,
                            provider: id,
                          })
                        }
                        className="h-7 gap-1 text-[11px]"
                      >
                        <Send className="h-3 w-3" />
                        {testingKey === `prov-${id}` ? "Testing…" : "Test"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
