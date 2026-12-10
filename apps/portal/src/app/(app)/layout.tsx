import { requireAccess } from "@buildx/auth/server";
import { AccessProvider } from "@buildx/auth/react";
import { getProfile } from "@buildx/db/queries/people";
import { createClient } from "@buildx/db/server";
import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const access = await requireAccess();
  const profile = await getProfile(await createClient(), access.userId);

  if (!profile?.onboarded_at) {
    redirect("/onboarding");
  }

  return (
    <AccessProvider access={access}>
      <PortalShell>{children}</PortalShell>
    </AccessProvider>
  );
}
