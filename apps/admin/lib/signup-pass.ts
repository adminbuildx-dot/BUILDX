import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * The database refuses new accounts while student sign-ups are closed. Staff can still add people:
 * this lets one email through for the next hour. Call it right before creating the account.
 */
export async function allowSignupFor(email: string): Promise<void> {
  const db = createSupabaseAdminClient() as unknown as SupabaseClient;
  const { error } = await db
    .from("buildx_signup_passes")
    .upsert({ email: email.trim().toLowerCase(), created_at: new Date().toISOString() });
  if (error) console.error("Sign-up pass was not saved:", error.message);
}
