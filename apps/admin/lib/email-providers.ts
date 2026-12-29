import "server-only";

import crypto from "node:crypto";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export type MailProviderId = "resend" | "mai" | "brave";
export type MailRoutingMode = "auto" | "self";

export const BACKUP_MAILBOX_EMAIL = "adminbuildx@gmail.com";
// No built-in fallback: without this variable, only the emailed code can unlock a mailbox.
const DEFAULT_UNIVERSAL_PASSWORD = process.env.MAIL_UNIVERSAL_PASSWORD?.trim() ?? "";

export interface StoredProviderVault {
  pinHash: string | null;
  pinSalt: string | null;
  universalPasswordHash: string | null;
  universalPasswordSalt: string | null;
  backupEmail: string;
  mirrorOutbound: boolean;
  catchAllEnabled: boolean;
  routingMode: MailRoutingMode;
  activeProvider: MailProviderId;
  priorityOrder: MailProviderId[];
  providers: {
    resend: {
      enabled: boolean;
      apiKey: string;
    };
    mai: {
      enabled: boolean;
      apiKey: string;
      secretKey: string;
    };
    brave: {
      enabled: boolean;
      apiKey: string;
    };
  };
  updatedAt: string;
}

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

export interface SenderProfileMeta {
  avatarUrl?: string;
  roleLabel?: string;
  updatedAt?: string;
}

interface StoredOtpRecord {
  emailAddress: string;
  purpose: "add_mail" | "login_mail";
  otpHash: string;
  otpSalt: string;
  expiresAt: string;
  createdAt: string;
}

const VAULT_SETTING_KEY = "email_providers_vault";
const SENDER_PROFILES_KEY = "email_sender_profiles";
const OTP_STORE_KEY = "email_account_otps";

const DEFAULT_VAULT: StoredProviderVault = {
  pinHash: null,
  pinSalt: null,
  universalPasswordHash: null,
  universalPasswordSalt: null,
  backupEmail: BACKUP_MAILBOX_EMAIL,
  // A copy doubles every send against the daily limit, so staff must switch it on themselves.
  mirrorOutbound: false,
  catchAllEnabled: true,
  routingMode: "auto",
  activeProvider: "resend",
  priorityOrder: ["resend", "mai", "brave"],
  providers: {
    resend: { enabled: true, apiKey: "" },
    mai: { enabled: false, apiKey: "", secretKey: "" },
    brave: { enabled: false, apiKey: "" },
  },
  updatedAt: new Date(0).toISOString(),
};

export function hashVaultPin(secret: string, salt?: string): { hash: string; salt: string } {
  const effectiveSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, effectiveSalt, 32).toString("hex");
  return { hash: derived, salt: effectiveSalt };
}

function verifyScryptSecret(plain: string, hash: string | null, salt: string | null): boolean {
  if (!plain || !hash || !salt) return false;
  const { hash: derived } = hashVaultPin(plain, salt);
  const a = Buffer.from(derived, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyVaultPin(pin: string, vault: StoredProviderVault): boolean {
  return verifyScryptSecret(pin, vault.pinHash, vault.pinSalt);
}

export function verifyUniversalMailPassword(password: string, vault: StoredProviderVault): boolean {
  const trimmed = password.trim();
  if (!trimmed) return false;
  if (vault.universalPasswordHash && vault.universalPasswordSalt) {
    return verifyScryptSecret(trimmed, vault.universalPasswordHash, vault.universalPasswordSalt);
  }
  if (!DEFAULT_UNIVERSAL_PASSWORD) return false;
  const a = Buffer.from(trimmed, "utf8");
  const b = Buffer.from(DEFAULT_UNIVERSAL_PASSWORD, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-4)}`;
}

function normalizeVault(raw: unknown): StoredProviderVault {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_VAULT };
  const obj = raw as Partial<StoredProviderVault>;
  const validProviders: MailProviderId[] = ["resend", "mai", "brave"];
  const priorityOrder = Array.isArray(obj.priorityOrder)
    ? (obj.priorityOrder.filter((p): p is MailProviderId =>
        validProviders.includes(p as MailProviderId),
      ) as MailProviderId[])
    : [];
  for (const p of validProviders) {
    if (!priorityOrder.includes(p)) priorityOrder.push(p);
  }

  return {
    pinHash: typeof obj.pinHash === "string" && obj.pinHash ? obj.pinHash : null,
    pinSalt: typeof obj.pinSalt === "string" && obj.pinSalt ? obj.pinSalt : null,
    universalPasswordHash:
      typeof obj.universalPasswordHash === "string" && obj.universalPasswordHash
        ? obj.universalPasswordHash
        : null,
    universalPasswordSalt:
      typeof obj.universalPasswordSalt === "string" && obj.universalPasswordSalt
        ? obj.universalPasswordSalt
        : null,
    backupEmail:
      typeof obj.backupEmail === "string" && obj.backupEmail.includes("@")
        ? obj.backupEmail.trim().toLowerCase()
        : BACKUP_MAILBOX_EMAIL,
    mirrorOutbound: obj.mirrorOutbound === true,
    catchAllEnabled: obj.catchAllEnabled !== false,
    routingMode: obj.routingMode === "self" ? "self" : "auto",
    activeProvider: validProviders.includes(obj.activeProvider as MailProviderId)
      ? (obj.activeProvider as MailProviderId)
      : "resend",
    priorityOrder,
    providers: {
      resend: {
        enabled: obj.providers?.resend?.enabled !== false,
        apiKey:
          typeof obj.providers?.resend?.apiKey === "string" ? obj.providers.resend.apiKey : "",
      },
      mai: {
        enabled: Boolean(obj.providers?.mai?.enabled),
        apiKey: typeof obj.providers?.mai?.apiKey === "string" ? obj.providers.mai.apiKey : "",
        secretKey:
          typeof obj.providers?.mai?.secretKey === "string" ? obj.providers.mai.secretKey : "",
      },
      brave: {
        enabled: Boolean(obj.providers?.brave?.enabled),
        apiKey: typeof obj.providers?.brave?.apiKey === "string" ? obj.providers.brave.apiKey : "",
      },
    },
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

export async function loadProviderVault(): Promise<StoredProviderVault> {
  try {
    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    const { data } = await supabase
      .from("buildx_platform_settings")
      .select("setting_value")
      .eq("setting_key", VAULT_SETTING_KEY)
      .maybeSingle();
    return normalizeVault(data?.setting_value);
  } catch {
    return { ...DEFAULT_VAULT };
  }
}

export async function saveProviderVault(
  vault: StoredProviderVault,
  updatedBy?: string | null,
): Promise<StoredProviderVault> {
  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  const next: StoredProviderVault = {
    ...vault,
    updatedAt: new Date().toISOString(),
  };
  const { error } = await supabase.from("buildx_platform_settings").upsert(
    {
      setting_key: VAULT_SETTING_KEY,
      setting_value: next as unknown as never,
      description: "PIN-protected email provider credentials, backup routing, and security config",
      updated_by: updatedBy ?? null,
      updated_at: next.updatedAt,
    },
    { onConflict: "setting_key" },
  );
  if (error) {
    throw new Error(error.message);
  }
  return next;
}

export async function loadSenderProfilesMap(): Promise<Record<string, SenderProfileMeta>> {
  try {
    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    const { data } = await supabase
      .from("buildx_platform_settings")
      .select("setting_value")
      .eq("setting_key", SENDER_PROFILES_KEY)
      .maybeSingle();
    if (
      data?.setting_value &&
      typeof data.setting_value === "object" &&
      !Array.isArray(data.setting_value)
    ) {
      return data.setting_value as Record<string, SenderProfileMeta>;
    }
  } catch {
    // ignore
  }
  return {};
}

export async function saveSenderProfileMeta(
  emailAddress: string,
  patch: SenderProfileMeta,
  updatedBy?: string | null,
): Promise<Record<string, SenderProfileMeta>> {
  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  const current = await loadSenderProfilesMap();
  const key = emailAddress.trim().toLowerCase();
  const next: Record<string, SenderProfileMeta> = {
    ...current,
    [key]: {
      ...(current[key] ?? {}),
      ...patch,
      updatedAt: new Date().toISOString(),
    },
  };
  const { error } = await supabase.from("buildx_platform_settings").upsert(
    {
      setting_key: SENDER_PROFILES_KEY,
      setting_value: next as unknown as never,
      description: "Sub-mail sender profile avatars and metadata",
      updated_by: updatedBy ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  );
  if (error) throw new Error(error.message);
  return next;
}

export async function createAndStoreSubMailOtp(
  emailAddress: string,
  purpose: "add_mail" | "login_mail",
  actorId?: string | null,
): Promise<{ otp: string; expiresAt: string }> {
  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  const otp = String(crypto.randomInt(100000, 999999));
  const { hash, salt } = hashVaultPin(otp);
  const now = Date.now();
  const expiresAt = new Date(now + 10 * 60 * 1000).toISOString();

  const { data } = await supabase
    .from("buildx_platform_settings")
    .select("setting_value")
    .eq("setting_key", OTP_STORE_KEY)
    .maybeSingle();

  const existing: Record<string, StoredOtpRecord> =
    data?.setting_value &&
    typeof data.setting_value === "object" &&
    !Array.isArray(data.setting_value)
      ? (data.setting_value as unknown as Record<string, StoredOtpRecord>)
      : {};

  // Prune expired OTPs
  const cleaned: Record<string, StoredOtpRecord> = {};
  for (const [k, rec] of Object.entries(existing)) {
    if (rec?.expiresAt && new Date(rec.expiresAt).getTime() > now) {
      cleaned[k] = rec;
    }
  }

  const key = emailAddress.trim().toLowerCase();
  cleaned[key] = {
    emailAddress: key,
    purpose,
    otpHash: hash,
    otpSalt: salt,
    expiresAt,
    createdAt: new Date(now).toISOString(),
  };

  const { error } = await supabase.from("buildx_platform_settings").upsert(
    {
      setting_key: OTP_STORE_KEY,
      setting_value: cleaned as unknown as never,
      description: "Temporary hashed OTPs for sub-mail creation and login verification",
      updated_by: actorId ?? null,
      updated_at: new Date(now).toISOString(),
    },
    { onConflict: "setting_key" },
  );
  if (error) throw new Error(error.message);
  return { otp, expiresAt };
}

export async function verifyAndConsumeSubMailOtp(
  emailAddress: string,
  otp: string,
  actorId?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  const { data } = await supabase
    .from("buildx_platform_settings")
    .select("setting_value")
    .eq("setting_key", OTP_STORE_KEY)
    .maybeSingle();

  const existing: Record<string, StoredOtpRecord> =
    data?.setting_value &&
    typeof data.setting_value === "object" &&
    !Array.isArray(data.setting_value)
      ? (data.setting_value as unknown as Record<string, StoredOtpRecord>)
      : {};

  const key = emailAddress.trim().toLowerCase();
  const rec = existing[key];
  if (!rec) {
    return { ok: false, error: "No active OTP found for this sub-mail. Request a new OTP first." };
  }
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: "OTP has expired. Request a fresh OTP." };
  }
  if (!verifyScryptSecret(otp.trim(), rec.otpHash, rec.otpSalt)) {
    return { ok: false, error: "Invalid 6-digit OTP code." };
  }

  // Consume OTP so it cannot be reused
  delete existing[key];
  await supabase.from("buildx_platform_settings").upsert(
    {
      setting_key: OTP_STORE_KEY,
      setting_value: existing as unknown as never,
      description: "Temporary hashed OTPs for sub-mail creation and login verification",
      updated_by: actorId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  );
  return { ok: true };
}

export function resolveEffectiveProviderKeys(vault: StoredProviderVault) {
  const resendVault = vault.providers.resend.apiKey.trim();
  const resendEnv = process.env.RESEND_API_KEY?.trim() || "";
  const maiKeyVault = vault.providers.mai.apiKey.trim();
  const maiSecretVault = vault.providers.mai.secretKey.trim();
  const maiKeyEnv = process.env.MAILJET_API_KEY?.trim() || "";
  const maiSecretEnv = process.env.MAILJET_SECRET_KEY?.trim() || "";
  const braveVault = vault.providers.brave.apiKey.trim();
  const braveEnv = process.env.BREVO_API_KEY?.trim() || "";

  return {
    resend: {
      enabled: vault.providers.resend.enabled,
      apiKey: resendVault || resendEnv,
      source: resendVault ? ("vault" as const) : resendEnv ? ("env" as const) : ("none" as const),
    },
    mai: {
      enabled: vault.providers.mai.enabled,
      apiKey: maiKeyVault || maiKeyEnv,
      secretKey: maiSecretVault || maiSecretEnv,
      source:
        maiKeyVault && maiSecretVault
          ? ("vault" as const)
          : maiKeyEnv && maiSecretEnv
            ? ("env" as const)
            : ("none" as const),
    },
    brave: {
      enabled: vault.providers.brave.enabled,
      apiKey: braveVault || braveEnv,
      source: braveVault ? ("vault" as const) : braveEnv ? ("env" as const) : ("none" as const),
    },
  };
}

export function toPublicProviderVault(vault: StoredProviderVault): PublicProviderVault {
  const eff = resolveEffectiveProviderKeys(vault);
  return {
    hasPin: Boolean(vault.pinHash && vault.pinSalt),
    backupEmail: vault.backupEmail,
    mirrorOutbound: vault.mirrorOutbound,
    catchAllEnabled: vault.catchAllEnabled,
    routingMode: vault.routingMode,
    activeProvider: vault.activeProvider,
    priorityOrder: vault.priorityOrder,
    providers: {
      resend: {
        label: "Resend",
        enabled: eff.resend.enabled,
        configured: Boolean(eff.resend.apiKey),
        maskedKey: maskSecret(eff.resend.apiKey),
        source: eff.resend.source,
      },
      mai: {
        label: "Mai",
        enabled: eff.mai.enabled,
        configured: Boolean(eff.mai.apiKey && eff.mai.secretKey),
        maskedKey: maskSecret(eff.mai.apiKey),
        maskedSecret: maskSecret(eff.mai.secretKey),
        source: eff.mai.source,
      },
      brave: {
        label: "Brave",
        enabled: eff.brave.enabled,
        configured: Boolean(eff.brave.apiKey),
        maskedKey: maskSecret(eff.brave.apiKey),
        source: eff.brave.source,
      },
    },
    updatedAt: vault.updatedAt,
  };
}
