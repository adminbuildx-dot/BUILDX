"use server";

import { authActionClient } from "@buildx/auth/actions";
import { createClient } from "@buildx/db/server";
import { AppError } from "@buildx/utils";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const optionalUrl = z
  .union([z.literal(""), z.url()])
  .refine(
    (value) => !value || ["http:", "https:"].includes(new URL(value).protocol),
    "Use an HTTP or HTTPS URL.",
  )
  .transform((value) => value || null);
const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$/),
  githubUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  bio: z.string().trim().max(500),
});

export const updateProfileAction = authActionClient
  .metadata({ actionName: "profile.update" })
  .inputSchema(updateProfileSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: input.fullName,
        handle: input.handle,
        github_url: input.githubUrl,
        linkedin_url: input.linkedinUrl,
        bio: input.bio || null,
      })
      .eq("id", access.userId)
      .select("id")
      .single();

    if (error?.code === "23505") throw new AppError("CONFLICT", "That handle is already taken.");
    if (error) throw new AppError("INTERNAL", "Your profile could not be updated.");

    revalidatePath("/profile");
    revalidatePath("/settings/profile");
    return { success: true };
  });
