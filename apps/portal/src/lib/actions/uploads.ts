"use server";

import { authActionClient } from "@buildx/auth/actions";
import { createAdminClient } from "@buildx/db/admin";
import { createPresignedUpload } from "@buildx/storage";
import { z } from "zod";

/** Kinds students may upload from the portal. Staff-only kinds (certificate backgrounds…) live in admin. */
const STUDENT_KINDS = ["avatar", "projectImage", "projectVideo"] as const;

export const presignUploadAction = authActionClient
  .metadata({ actionName: "uploads.presign" })
  .inputSchema(
    z.object({
      kind: z.enum(STUDENT_KINDS),
      name: z.string().max(200),
      type: z.string().max(100),
      size: z.number().int().positive(),
    }),
  )
  .action(async ({ parsedInput: f, ctx: { access } }) => {
    const signed = await createPresignedUpload({
      kind: f.kind,
      ownerId: access.userId,
      filename: f.name,
      contentType: f.type,
      size: f.size,
    });
    // Track every object so orphan cleanup + moderation can find it.
    await createAdminClient().from("media_assets").insert({
      bucket: signed.bucket,
      key: signed.key,
      content_type: f.type,
      size: f.size,
      uploaded_by: access.userId,
    });
    return signed;
  });
