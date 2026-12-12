"use server";

import { permissionActionClient } from "@buildx/auth/actions";
import { audit } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { AppError } from "@buildx/utils";
import { revalidatePath } from "next/cache";
import { z } from "zod";

async function reviewProject(projectId: string, action: string, comments: string) {
  const supabase = await createClient();
  const { data: project, error: lookupError } = await supabase
    .from("projects")
    .select("id, status")
    .eq("id", projectId)
    .maybeSingle();
  if (lookupError) throw new AppError("INTERNAL", "The project could not be loaded.");
  if (!project) throw new AppError("NOT_FOUND", "Project not found.");

  const { data, error } = await supabase.rpc("review_buildx_project", {
    p_project_id: project.id,
    p_action: action,
    p_comments: comments,
  });
  if (error) {
    throw new AppError(
      error.code === "42501" ? "FORBIDDEN" : "VALIDATION",
      error.code === "42501"
        ? "You are not allowed to perform this review action."
        : "The review action was rejected. Confirm the current project status and try again.",
    );
  }
  return { project, reviewEventId: data };
}

export const startReviewAction = permissionActionClient("projects:review")
  .metadata({ actionName: "approvals.startReview" })
  .inputSchema(z.object({ projectId: z.uuid() }))
  .action(async ({ parsedInput, ctx: { access } }) => {
    const { project, reviewEventId } = await reviewProject(
      parsedInput.projectId,
      "started_review",
      "",
    );
    const auditRecorded = await audit({
      access,
      action: "project.review_started",
      entityType: "projects",
      entityId: project.id,
      after: { review_event_id: reviewEventId },
    });
    revalidatePath(`/approvals/${project.id}`);
    revalidatePath("/approvals");
    return { success: true, auditRecorded };
  });

const reviewSchema = z
  .object({
    projectId: z.uuid(),
    action: z.enum(["approved", "rejected", "requested_changes"]),
    comments: z.string().trim().max(5000),
  })
  .refine((value) => value.action !== "requested_changes" || value.comments.length > 0, {
    message: "Add details about the information required.",
    path: ["comments"],
  });

export const submitReviewAction = permissionActionClient("projects:review")
  .metadata({ actionName: "approvals.review" })
  .inputSchema(reviewSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const { project, reviewEventId } = await reviewProject(
      parsedInput.projectId,
      parsedInput.action,
      parsedInput.comments,
    );
    const auditRecorded = await audit({
      access,
      action: "project.reviewed",
      entityType: "projects",
      entityId: project.id,
      after: { action: parsedInput.action, review_event_id: reviewEventId },
    });
    revalidatePath(`/approvals/${project.id}`);
    revalidatePath("/approvals");
    revalidatePath("/projects");
    return { success: true, auditRecorded };
  });
