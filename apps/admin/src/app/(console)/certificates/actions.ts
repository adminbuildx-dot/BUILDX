"use server";

import { permissionActionClient } from "@buildx/auth/actions";
import { audit } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { AppError } from "@buildx/utils";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const issueCertificateSchema = z.object({
  studentId: z.uuid(),
  certificateNumber: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  issuingOrganization: z.string().trim().max(200).optional(),
});

export const issueCertificateAction = permissionActionClient("certificates:issue")
  .metadata({ actionName: "certificates.issue" })
  .inputSchema(issueCertificateSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: certificateId, error } = await supabase.rpc("issue_buildx_certificate", {
      p_student_id: parsedInput.studentId,
      p_certificate_number: parsedInput.certificateNumber,
      p_certificate_title: parsedInput.title,
      p_description: parsedInput.description || undefined,
      p_issuing_organization: parsedInput.issuingOrganization || undefined,
    });
    if (error) {
      throw new AppError(
        error.code === "42501" ? "FORBIDDEN" : "VALIDATION",
        error.code === "42501"
          ? "You are not allowed to issue certificates."
          : "The certificate could not be issued. Verify the student ID and certificate number.",
      );
    }

    await audit({
      access,
      action: "certificates.issued",
      entityType: "buildx_certificates",
      entityId: certificateId,
    });
    revalidatePath("/certificates");
    return { id: certificateId };
  });

export const revokeCertificateAction = permissionActionClient("certificates:revoke")
  .metadata({ actionName: "certificates.revoke" })
  .inputSchema(z.object({ certificateId: z.uuid(), reason: z.string().trim().min(3).max(1000) }))
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("revoke_buildx_certificate", {
      p_certificate_id: parsedInput.certificateId,
      p_reason: parsedInput.reason,
    });
    if (error) throw new AppError("INTERNAL", "The certificate could not be revoked.");
    if (!data) throw new AppError("CONFLICT", "The certificate was not revoked.");

    await audit({
      access,
      action: "certificates.revoked",
      entityType: "buildx_certificates",
      entityId: parsedInput.certificateId,
      after: { reason: parsedInput.reason },
    });
    revalidatePath("/certificates");
  });
