import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@buildx/db/types";
import { isStaffRole } from "@buildx/auth";
import { safeNext } from "@/lib/safe-next";

export function resolveRoleRedirect(
  roles: readonly Database["public"]["Enums"]["app_role"][],
  next: string | null | undefined,
  adminUrl: string,
) {
  const requested = safeNext(next);
  if (roles.some(isStaffRole)) {
    try {
      const target = new URL(requested);
      if (target.origin === new URL(adminUrl).origin) return target.toString();
    } catch {
      // Relative student routes are not valid destinations for staff.
    }
    return new URL("/", adminUrl).toString();
  }
  return requested.startsWith("/") ? requested : "/";
}

export async function getRoleRedirect(
  supabase: SupabaseClient<Database>,
  userId: string,
  next: string | null | undefined,
  adminUrl: string,
) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw error;
  return resolveRoleRedirect(
    (data ?? []).map(({ role }) => role),
    next,
    adminUrl,
  );
}
