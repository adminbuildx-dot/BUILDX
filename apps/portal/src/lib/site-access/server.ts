import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/config";
import { OPEN_ACCESS, type SiteAccess } from "./types";

const FRESH_MS = 8_000;
const cache = new Map<string, { at: number; value: SiteAccess }>();

/**
 * Reads the switches, remembering them for a few seconds so busy moments do not hit the database.
 * If the database cannot be reached, the last known state is kept.
 */
export async function getSiteAccess(previewKey?: string): Promise<SiteAccess> {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return OPEN_ACCESS;

  const key = previewKey && /^[a-f0-9]{32}$/.test(previewKey) ? previewKey : "";
  const known = cache.get(key);
  if (known && Date.now() - known.at < FRESH_MS) return known.value;

  try {
    const response = await fetch(`${url}/rest/v1/rpc/buildx_site_access`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_preview: key || null }),
      cache: "no-store",
      signal: AbortSignal.timeout(4_000),
    });
    if (!response.ok) throw new Error(`Site access returned ${response.status}`);
    const value = { ...OPEN_ACCESS, ...((await response.json()) as Partial<SiteAccess>) };
    if (cache.size > 200) cache.clear();
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (error) {
    console.error("Could not read site access:", error instanceof Error ? error.message : error);
    return known?.value ?? cache.get("")?.value ?? OPEN_ACCESS;
  }
}
