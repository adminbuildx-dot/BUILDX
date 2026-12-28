import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import {
  hashVaultPin,
  loadProviderVault,
  saveProviderVault,
  verifyVaultPin,
} from "@/lib/email-providers";

export const dynamic = "force-dynamic";

const PIN_RE = /^\d{4,8}$/;

export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      action?: "verify" | "set" | "change";
      pin?: string;
      currentPin?: string;
      newPin?: string;
    };

    const vault = await loadProviderVault();
    const action = body.action ?? "verify";

    if (action === "verify") {
      if (!vault.pinHash || !vault.pinSalt) {
        return NextResponse.json(
          { ok: false, error: "No Security PIN is configured yet." },
          { status: 400 },
        );
      }
      const pin = String(body.pin ?? "").trim();
      if (!verifyVaultPin(pin, vault)) {
        return NextResponse.json({ ok: false, error: "Incorrect Security PIN." }, { status: 403 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "set") {
      if (vault.pinHash && vault.pinSalt) {
        return NextResponse.json(
          { ok: false, error: "Security PIN is already set. Use Change PIN instead." },
          { status: 400 },
        );
      }
      const newPin = String(body.newPin ?? body.pin ?? "").trim();
      if (!PIN_RE.test(newPin)) {
        return NextResponse.json(
          { ok: false, error: "Security PIN must be 4 to 8 digits." },
          { status: 400 },
        );
      }
      const { hash, salt } = hashVaultPin(newPin);
      vault.pinHash = hash;
      vault.pinSalt = salt;
      await saveProviderVault(vault, auth.user.id);
      return NextResponse.json({ ok: true });
    }

    if (action === "change") {
      const currentPin = String(body.currentPin ?? "").trim();
      const newPin = String(body.newPin ?? "").trim();
      if (!vault.pinHash || !vault.pinSalt || !verifyVaultPin(currentPin, vault)) {
        return NextResponse.json(
          { ok: false, error: "Current Security PIN is incorrect." },
          { status: 403 },
        );
      }
      if (!PIN_RE.test(newPin)) {
        return NextResponse.json(
          { ok: false, error: "New Security PIN must be 4 to 8 digits." },
          { status: 400 },
        );
      }
      const { hash, salt } = hashVaultPin(newPin);
      vault.pinHash = hash;
      vault.pinSalt = salt;
      await saveProviderVault(vault, auth.user.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Invalid PIN action." }, { status: 400 });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid PIN request." }, { status: 400 });
  }
}
