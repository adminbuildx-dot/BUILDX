"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createAdminClient } from "@buildx/db/admin";
import { createClient } from "@buildx/db/server";
import { AppError, slugify } from "@buildx/utils";
import { onboardingSchema } from "@buildx/validators";
import { redirect } from "next/navigation";

export const completeOnboardingAction = authActionClient
  .metadata({ actionName: "profile.onboard" })
  .inputSchema(onboardingSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const supabase = await createClient();
    if (input.skills.length) {
      // Skills are a shared taxonomy (insert needs taxonomy:write), so new names are created with the
      // service client — only after slugifying, and only names, never arbitrary columns.
      const rows = [...new Map(input.skills.map((n) => [slugify(n), n])).entries()]
        .filter(([slug]) => slug)
        .map(([slug, name]) => ({ slug, name }));
      const { data: skills, error: taxonomyError } = rows.length
        ? await createAdminClient().from("skills").upsert(rows, { onConflict: "slug" }).select("id")
        : { data: [], error: null };
      if (taxonomyError) throw new AppError("INTERNAL", "Your skills could not be saved.");
      if (skills?.length) {
        const { error: skillsError } = await supabase.from("profile_skills").upsert(
          skills.map((s) => ({ profile_id: access.userId, skill_id: s.id })),
          { onConflict: "profile_id,skill_id", ignoreDuplicates: true },
        );
        if (skillsError) throw new AppError("INTERNAL", "Your skills could not be saved.");
      }
    }

    const now = new Date().toISOString();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: input.fullName,
        handle: input.handle,
        department_id: input.departmentId,
        graduation_year: input.graduationYear,
        roll_number: input.rollNumber,
        github_url: input.githubUrl ?? null,
        linkedin_url: input.linkedinUrl ?? null,
        bio: input.bio ?? null,
        consent_at: now,
        onboarded_at: now,
      })
      .eq("id", access.userId)
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") throw new AppError("CONFLICT", "That handle is already taken.");
      throw new AppError("INTERNAL", "Your profile could not be saved. Please try again.");
    }

    await audit({
      access,
      action: "profile.onboarded",
      entityType: "profile",
      entityId: access.userId,
    });
    redirect("/");
  });
