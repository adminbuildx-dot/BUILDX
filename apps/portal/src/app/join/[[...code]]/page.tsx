import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JoinForm } from "@/components/join/join-form";
import { PublicFrame } from "@/components/join/public-frame";
import { cleanSource, type JoinRole } from "@/lib/join";
import { loadRoleForms } from "@/lib/join-form-server";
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
  const source = cleanSource(Array.isArray(from) ? from[0] : from);
  // Login and Sign Up on the public site lead here until the portal opens.
  const wantedAccount = source === "login" || source === "signup";
  if (wantedAccount && (access.portalOpen || access.preview)) redirect(`/${source}`);
  const admin = createAdminSupabaseClient();
  let roles: JoinRole[] = [];

  if (admin && access.applicationsOpen) {
    const [roleRows, formFor] = await Promise.all([
      admin
        .from("buildx_join_roles")
        .select("code, title, summary, closes_at, form_fields")
        .eq("is_open", true)
        .order("created_at"),
      loadRoleForms(admin),
    ]);
    const now = new Date();
    roles = (roleRows.data ?? [])
      .filter((role) => !role.closes_at || new Date(role.closes_at) > now)
      .map((role) => ({
        code: role.code,
        title: role.title,
        summary: role.summary,
        fields: formFor(role.form_fields),
      }));
  }

  if (wantedAccount && roles.length === 0) redirect("/closed");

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
      {wantedAccount ? (
        <p className="bg-card mb-8 rounded-xl border px-4 py-3 text-sm sm:mb-10">
          <strong className="font-semibold">Student accounts open at launch.</strong> Until then,
          you can register for the BuildX team here.
        </p>
      ) : null}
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
          initialCode={matched ? requested : roles.length === 1 ? roles[0]!.code : ""}
          closedCode={requested && !matched ? requested : ""}
          source={source}
        />
      )}
    </PublicFrame>
  );
}
