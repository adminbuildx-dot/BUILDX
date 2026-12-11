"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createAdminClient } from "@buildx/db/admin";
import { createClient } from "@buildx/db/server";
import { AppError, slugify } from "@buildx/utils";
import { createProjectSchema, submitProjectSchema } from "@buildx/validators";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

/**
 * Create a draft project. Team projects also create a team (caller = lead) and email invites
 * (the on_team_invite_created trigger enqueues the notification + email via the outbox).
 */
export const createProjectAction = authActionClient
  .metadata({ actionName: "project.create" })
  .inputSchema(createProjectSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const supabase = await createClient();
    const slug = `${slugify(input.title).slice(0, 60)}-${crypto.randomUUID().slice(0, 6)}`;
    const warnings: ("stack" | "invites")[] = [];

    let teamId: string | null = null;
    if (input.kind === "team") {
      const { data: team, error } = await supabase
        .from("teams")
        .insert({
          name: input.title,
          slug,
          created_by: access.userId,
          department_id: input.departmentId,
        })
        .select("id")
        .single();
      if (error) throw new AppError("INTERNAL", "The project team could not be created.");
      teamId = team.id;
      const { error: memberError } = await supabase
        .from("team_members")
        .insert({ team_id: team.id, profile_id: access.userId, role: "lead" });
      if (memberError) {
        await supabase.from("teams").delete().eq("id", team.id);
        throw new AppError("INTERNAL", "The project team could not be created.");
      }
    }

    const { data: project, error } = await supabase
      .from("projects")
      .insert({
        slug,
        title: input.title,
        tagline: input.tagline,
        problem: input.problem ?? null,
        solution: input.solution ?? null,
        impact: input.impact ?? null,
        kind: input.kind,
        department_id: input.departmentId,
        owner_id: access.userId,
        team_id: teamId,
        repo_url: input.repoUrl ?? null,
        demo_url: input.demoUrl ?? null,
        video_url: input.videoUrl ?? null,
      })
      .select("id")
      .single();
    if (error) {
      if (teamId) await supabase.from("teams").delete().eq("id", teamId);
      if (error.code === "23505")
        throw new AppError("CONFLICT", "A project with this repository already exists on BuildX.");
      throw new AppError("INTERNAL", "Your project could not be created. Please try again.");
    }
    const { error: ownerError } = await supabase
      .from("project_members")
      .insert({ project_id: project.id, profile_id: access.userId, role: "lead" });
    if (ownerError) {
      await supabase.from("projects").delete().eq("id", project.id);
      if (teamId) await supabase.from("teams").delete().eq("id", teamId);
      throw new AppError("INTERNAL", "The project could not be fully initialized.");
    }

    if (input.techStack.length) {
      const rows = [...new Map(input.techStack.map((n) => [slugify(n), n])).entries()]
        .filter(([s]) => s)
        .map(([s, name]) => ({ slug: s, name }));
      // tech_stacks is shared taxonomy (taxonomy:write); create missing names with the service client.
      const { data: techs, error: taxonomyError } = await createAdminClient()
        .from("tech_stacks")
        .upsert(rows, { onConflict: "slug" })
        .select("id");
      if (taxonomyError || !techs?.length) {
        warnings.push("stack");
      } else {
        const { error: linkError } = await supabase
          .from("project_tech_stacks")
          .insert(techs.map((t) => ({ project_id: project.id, tech_stack_id: t.id })));
        if (linkError) warnings.push("stack");
      }
    }

    if (teamId && input.inviteEmails.length) {
      const emails = [...new Set(input.inviteEmails)].filter(
        (email) => email.toLowerCase() !== access.email.toLowerCase(),
      );
      if (emails.length) {
        const { error: inviteError } = await supabase.from("team_invites").insert(
          emails.map((email) => ({
            team_id: teamId,
            project_id: project.id,
            email,
            invited_by: access.userId,
          })),
        );
        if (inviteError) warnings.push("invites");
      }
    }

    await audit({
      access,
      action: "project.created",
      entityType: "project",
      entityId: project.id,
      after: { title: input.title, kind: input.kind },
    });
    revalidatePath("/projects");
    const warningQuery = warnings.length ? `?warning=${warnings.join(".")}` : "";
    redirect(`/projects/${project.id}${warningQuery}`);
  });

/** Submit for review. All status changes go through the transition_project_status RPC (state machine + history). */
export const submitProjectAction = authActionClient
  .metadata({ actionName: "project.submit" })
  .inputSchema(submitProjectSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("transition_project_status", {
      p_project_id: parsedInput.projectId,
      p_to: "submitted",
    });
    if (error)
      throw new AppError(
        error.code === "42501" ? "FORBIDDEN" : "VALIDATION",
        error.code === "42501"
          ? "You don't have permission to submit this project."
          : "This project cannot be submitted in its current state.",
      );
    await audit({
      access,
      action: "project.submitted",
      entityType: "project",
      entityId: parsedInput.projectId,
      after: { status: data.status },
    });
    revalidatePath(`/projects/${parsedInput.projectId}`);
    revalidatePath("/projects");
    return { status: data.status };
  });

/** Toggle an upvote on a published project (one per user, enforced by unique index + RLS). */
export const toggleUpvoteAction = authActionClient
  .metadata({ actionName: "project.upvote" })
  .inputSchema(z.object({ projectId: z.uuid() }))
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: existing, error: lookupError } = await supabase
      .from("project_upvotes")
      .select("id")
      .eq("project_id", parsedInput.projectId)
      .eq("profile_id", access.userId)
      .maybeSingle();
    if (lookupError) throw new AppError("INTERNAL", "Could not update your vote.");
    if (existing) {
      const { error } = await supabase
        .from("project_upvotes")
        .delete()
        .eq("id", existing.id)
        .eq("profile_id", access.userId);
      if (error) throw new AppError("INTERNAL", "Could not remove your vote.");
      revalidatePath(`/projects/${parsedInput.projectId}/upvote`);
      return { upvoted: false };
    }
    const { error } = await supabase
      .from("project_upvotes")
      .insert({ project_id: parsedInput.projectId, profile_id: access.userId });
    if (error) throw new AppError("VALIDATION", "You can only upvote published projects.");
    revalidatePath(`/projects/${parsedInput.projectId}/upvote`);
    return { upvoted: true };
  });
