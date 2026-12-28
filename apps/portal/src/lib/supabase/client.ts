import { createBrowserClient } from "@supabase/ssr";
import { PORTAL_AUTH_COOKIE, getSupabaseAnonKey, getSupabaseUrl } from "./config";

export function createBrowserSupabaseClient() {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return null;
  return createBrowserClient(url, anonKey, { cookieOptions: PORTAL_AUTH_COOKIE });
}
