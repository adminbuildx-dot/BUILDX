import { requireAccess } from "@buildx/auth/server";
import { AccessProvider } from "@buildx/auth/react";
import { getProfile } from "@buildx/db/queries/people";
import { createClient } from "@buildx/db/server";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await requireAccess();
  const supabase = await createClient();
  const [profile, { data: notifications, error }] = await Promise.all([
    getProfile(supabase, access.userId),
    supabase
      .from("notifications")
      .select("id, title, body, href, read_at, created_at")
      .eq("user_id", access.userId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (!profile?.onboarded_at) {
    redirect("/onboarding");
  }
  if (error) throw error;

  return (
    <AccessProvider access={access}>
      <PortalShell
        user={{
          fullName: profile.full_name ?? access.email,
          email: access.email,
          avatarUrl: profile.avatar_url,
        }}
        notifications={(notifications ?? []).map((notification) => ({
          id: notification.id,
          title: notification.title,
          body: notification.body,
          href: notification.href,
          readAt: notification.read_at,
          createdAt: notification.created_at,
        }))}
      >
        {children}
      </PortalShell>
    </AccessProvider>
  );
}
