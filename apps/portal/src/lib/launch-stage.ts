import { createHash, timingSafeEqual } from "node:crypto";

/** "rehearsal" plays everything without opening the portal. */
export type LaunchMode = "off" | "rehearsal" | "live";
export type LaunchStage = { mode: LaunchMode; keyHash: string; createdBy: string | null };
export const LAUNCH_STAGE_KEY = "launch_stage";

export function readLaunchStage(raw: unknown): LaunchStage {
  const saved = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    mode: saved.mode === "live" || saved.mode === "rehearsal" ? saved.mode : "off",
    keyHash: typeof saved.keyHash === "string" ? saved.keyHash : "",
    createdBy: typeof saved.createdBy === "string" ? saved.createdBy : null,
  };
}

/** Only a fingerprint of the stage key is stored, so nobody can read the key from the database. */
export function isStageKey(stage: LaunchStage, key: unknown): boolean {
  if (stage.mode === "off" || typeof key !== "string" || !/^[a-f0-9]{32}$/.test(key)) return false;
  if (!/^[a-f0-9]{64}$/.test(stage.keyHash)) return false;
  const given = createHash("sha256").update(key).digest();
  return timingSafeEqual(given, Buffer.from(stage.keyHash, "hex"));
}

type Access = { portalOpen?: unknown; autoOpen?: unknown; opensAt?: unknown };
export function isOpen(raw: unknown, now = Date.now()): boolean {
  const access = (raw && typeof raw === "object" ? raw : {}) as Access;
  if (access.portalOpen === true) return true;
  const opensAt = typeof access.opensAt === "string" ? Date.parse(access.opensAt) : NaN;
  return access.autoOpen === true && opensAt <= now;
}
