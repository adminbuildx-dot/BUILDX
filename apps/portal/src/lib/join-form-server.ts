import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultFields, readFields, type JoinField } from "@/lib/join-fields";

/** The form for a role: its own if staff made one, otherwise the standard form. */
export async function loadRoleForms(admin: SupabaseClient) {
  const { data } = await admin.from("departments").select("code, name").order("code");
  const standard = defaultFields(
    (data ?? []).filter((row): row is { code: string; name: string } => row.code && row.name),
  );
  return (saved: unknown): JoinField[] => {
    const result = saved ? readFields(saved) : null;
    return result?.ok ? result.fields : standard;
  };
}
