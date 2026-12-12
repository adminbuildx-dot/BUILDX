import { AccessProvider } from "@buildx/auth/react";
import { requireStaff } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { AdminShell } from "@/components/admin-shell";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const access = await requireStaff();
  const supabase = await createClient();
  const [profileResult, projectResult] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", access.userId).maybeSingle(),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "under_review"]),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (projectResult.error) throw projectResult.error;

  return (
    <AccessProvider access={access}>
      <AdminShell
        user={{
          id: access.userId,
          name: profileResult.data?.full_name ?? access.email,
          email: access.email,
        }}
        badges={{ "/approvals": projectResult.count ?? 0 }}
      >
        {children}
      </AdminShell>
    </AccessProvider>
  );
}
