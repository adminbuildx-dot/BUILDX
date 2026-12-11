import { requireAccess } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Card, CardContent } from "@buildx/ui/components/card";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Edit profile" };

export default async function EditProfilePage() {
  const access = await requireAccess();
  const { data: profile, error } = await (await createClient())
    .from("profiles")
    .select("full_name, handle, github_url, linkedin_url, bio, onboarded_at")
    .eq("id", access.userId)
    .maybeSingle();

  if (error) throw error;
  if (!profile) notFound();
  if (!profile.onboarded_at) redirect("/onboarding");

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Edit profile"
        description="Update the profile details shown to other BuildX students."
        breadcrumbs={[{ label: "My profile", href: "/profile" }, { label: "Edit" }]}
      />
      <Card>
        <CardContent className="pt-6">
          <ProfileForm
            values={{
              fullName: profile.full_name ?? "",
              handle: profile.handle ?? "",
              githubUrl: profile.github_url ?? "",
              linkedinUrl: profile.linkedin_url ?? "",
              bio: profile.bio ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
