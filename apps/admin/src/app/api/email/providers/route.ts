import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import {
  hashVaultPin,
  loadProviderVault,
  saveProviderVault,
  toPublicProviderVault,
  verifyVaultPin,
  type MailProviderId,
  type MailRoutingMode,
} from "@/lib/email-providers";

export const dynamic = "force-dynamic";

const VALID_PROVIDERS: MailProviderId[] = ["resend", "mai", "brave"];

export async function GET(req: NextRequest) {
  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const vault = await loadProviderVault();
  return NextResponse.json({ vault: toPublicProviderVault(vault) });
}

export async function PATCH(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      pin?: string;
      newPin?: string;
      backupEmail?: string;
      mirrorOutbound?: boolean;
      catchAllEnabled?: boolean;
      routingMode?: MailRoutingMode;
      activeProvider?: MailProviderId;
      priorityOrder?: MailProviderId[];
      providers?: {
        resend?: { enabled?: boolean; apiKey?: string };
        mai?: { enabled?: boolean; apiKey?: string; secretKey?: string };
        brave?: { enabled?: boolean; apiKey?: string };
      };
    };

    const current = await loadProviderVault();
    const isModifyingSecrets = Boolean(
      body.providers?.resend?.apiKey !== undefined ||
      body.providers?.mai?.apiKey !== undefined ||
      body.providers?.mai?.secretKey !== undefined ||
      body.providers?.brave?.apiKey !== undefined,
    );

    if (isModifyingSecrets) {
      if (current.pinHash && current.pinSalt) {
        const providedPin = String(body.pin ?? "").trim();
        if (!providedPin || !verifyVaultPin(providedPin, current)) {
          return NextResponse.json(
            { error: "Invalid Security PIN. Unlock with your PIN to update API keys." },
            { status: 403 },
          );
        }
      } else {
        const initPin = String(body.newPin ?? body.pin ?? "").trim();
        if (!/^\d{4,8}$/.test(initPin)) {
          return NextResponse.json(
            { error: "Set a 4–8 digit Security PIN before saving API keys." },
            { status: 400 },
          );
        }
        const { hash, salt } = hashVaultPin(initPin);
        current.pinHash = hash;
        current.pinSalt = salt;
      }
    }

    if (typeof body.backupEmail === "string" && body.backupEmail.trim().includes("@")) {
      current.backupEmail = body.backupEmail.trim().toLowerCase();
    }
    if (typeof body.mirrorOutbound === "boolean") {
      current.mirrorOutbound = body.mirrorOutbound;
    }
    if (typeof body.catchAllEnabled === "boolean") {
      current.catchAllEnabled = body.catchAllEnabled;
    }
    if (body.routingMode === "auto" || body.routingMode === "self") {
      current.routingMode = body.routingMode;
    }

    if (body.activeProvider && VALID_PROVIDERS.includes(body.activeProvider)) {
      current.activeProvider = body.activeProvider;
    }

    if (Array.isArray(body.priorityOrder)) {
      const cleaned = body.priorityOrder.filter((p): p is MailProviderId =>
        VALID_PROVIDERS.includes(p),
      );
      for (const p of VALID_PROVIDERS) {
        if (!cleaned.includes(p)) cleaned.push(p);
      }
      current.priorityOrder = cleaned;
    }

    if (body.providers?.resend) {
      if (typeof body.providers.resend.enabled === "boolean") {
        current.providers.resend.enabled = body.providers.resend.enabled;
      }
      if (typeof body.providers.resend.apiKey === "string") {
        current.providers.resend.apiKey = body.providers.resend.apiKey.trim();
      }
    }

    if (body.providers?.mai) {
      if (typeof body.providers.mai.enabled === "boolean") {
        current.providers.mai.enabled = body.providers.mai.enabled;
      }
      if (typeof body.providers.mai.apiKey === "string") {
        current.providers.mai.apiKey = body.providers.mai.apiKey.trim();
      }
      if (typeof body.providers.mai.secretKey === "string") {
        current.providers.mai.secretKey = body.providers.mai.secretKey.trim();
      }
    }

    if (body.providers?.brave) {
      if (typeof body.providers.brave.enabled === "boolean") {
        current.providers.brave.enabled = body.providers.brave.enabled;
      }
      if (typeof body.providers.brave.apiKey === "string") {
        current.providers.brave.apiKey = body.providers.brave.apiKey.trim();
      }
    }

    const saved = await saveProviderVault(current, auth.user.id);
    return NextResponse.json({ ok: true, vault: toPublicProviderVault(saved) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to save provider configuration." },
      { status: 400 },
    );
  }
}
