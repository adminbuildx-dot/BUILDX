import { createHash, randomBytes } from "node:crypto";

/** Marks a browser that opened the application form, so each device can apply once. */
export const DEVICE_COOKIE = "buildx-device";

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? "";

/** One-way fingerprint: the stored value cannot be turned back into the original. */
export function fingerprint(kind: "device" | "address" | "token", value: string): string {
  return createHash("sha256").update(`${secret()}:${kind}:${value}`).digest("hex").slice(0, 40);
}

export function isDeviceId(value: string | undefined): value is string {
  return Boolean(value && /^[0-9a-f-]{36}$/.test(value));
}

/** The private link in the confirmation email. */
export function createManageToken(): string {
  return randomBytes(24).toString("hex");
}

export function isManageToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{48}$/.test(value);
}
