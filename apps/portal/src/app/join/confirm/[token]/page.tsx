import type { Metadata } from "next";
import { ConfirmApplication } from "@/components/join/confirm-application";
import { PublicFrame } from "@/components/join/public-frame";
import { fingerprint, isManageToken } from "@/lib/join-identity";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Your BuildX application" },
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function ConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = createAdminSupabaseClient();
  const { data } =
    admin && isManageToken(token)
      ? await admin
          .from("buildx_join_applications")
          .select(
            "reference, full_name, roll_number, department_code, email_confirmed_at, buildx_join_roles(title, code)",
          )
          .eq("manage_token_hash", fingerprint("token", token))
          .maybeSingle()
      : { data: null };
  const role = data?.buildx_join_roles as unknown as { title: string; code: string } | null;

  return (
    <PublicFrame>
      {data ? (
        <ConfirmApplication
          token={token}
          alreadyConfirmed={Boolean(data.email_confirmed_at)}
          rows={[
            ["Reference", data.reference],
            ["Role", role ? `${role.title} (${role.code})` : ""],
            ["Name", data.full_name],
            ["Roll number", data.roll_number],
            ["Department", data.department_code],
          ]}
        />
      ) : (
        <div className="max-w-xl space-y-3 py-8">
          <h1 className="text-3xl font-bold tracking-tight">This link is not valid</h1>
          <p className="text-muted-foreground">
            The application may have been removed. Open the newest email from BuildX, or write to
            us.
          </p>
        </div>
      )}
    </PublicFrame>
  );
}
