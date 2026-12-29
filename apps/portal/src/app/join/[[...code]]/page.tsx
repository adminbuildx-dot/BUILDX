import type { Metadata } from "next";
import { cookies } from "next/headers";
import { JoinForm } from "@/components/join/join-form";
import { PublicFrame } from "@/components/join/public-frame";
import { cleanSource, type JoinRole } from "@/lib/join";
import { DEVICE_COOKIE, fingerprint, isDeviceId } from "@/lib/join-identity";
import { getSiteAccess } from "@/lib/site-access/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Join the BuildX team" },
  description: "Apply to help build BuildX at Sri Venkateswara College of Engineering.",
};

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ code?: string[] }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const [{ code }, { from }, access] = await Promise.all([params, searchParams, getSiteAccess()]);
  const admin = createAdminSupabaseClient();
  let roles: JoinRole[] = [];
  let departments: { code: string; name: string }[] = [];

  if (admin && access.applicationsOpen) {
    const [roleRows, departmentRows] = await Promise.all([
      admin
        .from("buildx_join_roles")
        .select("code, title, summary, closes_at")
        .eq("is_open", true)
        .order("created_at"),
      admin.from("departments").select("code, name").order("code"),
    ]);
    const now = new Date();
    roles = (roleRows.data ?? [])
      .filter((role) => !role.closes_at || new Date(role.closes_at) > now)
      .map(({ code: roleCode, title, summary }) => ({ code: roleCode, title, summary }));
    departments = (departmentRows.data ?? []).filter((row) => row.code && row.name);
  }

  const deviceId = (await cookies()).get(DEVICE_COOKIE)?.value;
  const { data: earlier } =
    admin && isDeviceId(deviceId)
      ? await admin
          .from("buildx_join_applications")
          .select("reference")
          .eq("device_hash", fingerprint("device", deviceId))
          .maybeSingle()
      : { data: null };

  const requested = code?.[0]?.toUpperCase() ?? "";
  const matched = roles.some((role) => role.code === requested);

  return (
    <PublicFrame>
      {earlier ? (
        <div className="max-w-xl space-y-4 py-8">
          <h1 className="text-3xl font-bold tracking-tight">You have already applied</h1>
          <p className="text-muted-foreground">
            An application was sent from this device with reference{" "}
            <span className="text-foreground font-mono font-semibold">{earlier.reference}</span>.
            Each student applies once. To check or withdraw it, use the link in the confirmation
            email.
          </p>
          <p className="text-muted-foreground text-sm">
            Not you? Apply from your own phone or laptop.
          </p>
        </div>
      ) : roles.length === 0 ? (
        <div className="max-w-xl space-y-3 py-8">
          <h1 className="text-3xl font-bold tracking-tight">Applications are closed</h1>
          <p className="text-muted-foreground">
            We are not taking applications at the moment. Please check back later.
          </p>
        </div>
      ) : (
        <JoinForm
          roles={roles}
          departments={departments}
          initialCode={matched ? requested : roles.length === 1 ? roles[0]!.code : ""}
          closedCode={requested && !matched ? requested : ""}
          source={cleanSource(Array.isArray(from) ? from[0] : from)}
        />
      )}
    </PublicFrame>
  );
}
