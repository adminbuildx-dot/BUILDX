import { requirePermission } from "@buildx/auth/server";
import { getProjectById, getStatusHistory } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Timeline } from "@buildx/ui/blocks/timeline";
import { Badge } from "@buildx/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@buildx/ui/components/card";
import { formatDateTime } from "@buildx/utils";
import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewForm, StartReviewButton } from "./review-panel";

export const metadata: Metadata = { title: "Review project" };

function safeExternalUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default async function ApprovalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePermission("projects:review");
  const supabase = await createClient();
  const project = await getProjectById(supabase, id);
  if (!project) notFound();

  const memberIds = project.members.map((member) => member.id);
  const [{ data: profiles, error: profilesError }, history] = await Promise.all([
    memberIds.length
      ? supabase.from("profiles").select("id, full_name, roll_number").in("id", memberIds)
      : Promise.resolve({ data: [], error: null }),
    getStatusHistory(supabase, id),
  ]);
  if (profilesError) throw profilesError;
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const links = [
    { label: "Repository", href: safeExternalUrl(project.github_url) },
    { label: "Live demo", href: safeExternalUrl(project.demo_url) },
  ].filter((link): link is { label: string; href: string } => !!link.href);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={project.title}
        description={project.category ?? "Project submission"}
        breadcrumbs={[{ label: "Approvals", href: "/approvals" }, { label: project.title }]}
        actions={<StatusBadge status={project.status} />}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Submission</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">Type</dt>
                  <dd className="capitalize">{project.submission_type}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Submitted</dt>
                  <dd>{formatDateTime(project.submitted_at)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Team size</dt>
                  <dd>{project.members.length}</dd>
                </div>
              </dl>
              <section>
                <h3 className="mb-1 font-medium">Description</h3>
                <p className="text-muted-foreground whitespace-pre-line">{project.description}</p>
              </section>
              {links.length ? (
                <div className="flex flex-wrap gap-3">
                  {links.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline"
                    >
                      {link.label} <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ))}
                </div>
              ) : null}
              {project.technologies.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {project.technologies.map((technology) => (
                    <Badge key={technology} variant="secondary">
                      {technology}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {project.review_notes ? (
                <section>
                  <h3 className="mb-1 font-medium">Latest review notes</h3>
                  <p className="text-muted-foreground whitespace-pre-line">
                    {project.review_notes}
                  </p>
                </section>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Team members</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {project.members.map((member) => {
                const profile = profileById.get(member.id);
                return (
                  <div key={member.id} className="flex justify-between gap-3">
                    <span>
                      {profile?.full_name ?? "Student"}
                      {profile?.roll_number ? ` · ${profile.roll_number}` : ""}
                    </span>
                    <span className="text-muted-foreground capitalize">{member.memberRole}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Review history</CardTitle>
            </CardHeader>
            <CardContent>
              <Timeline
                items={history.map((event) => ({
                  id: event.id,
                  title: event.action.replaceAll("_", " "),
                  description: event.comments ?? undefined,
                  at: event.created_at,
                }))}
              />
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          {project.status === "pending" ? <StartReviewButton projectId={project.id} /> : null}
          {project.status === "under_review" ? <ReviewForm projectId={project.id} /> : null}
        </div>
      </div>
    </div>
  );
}
