import { requireAccess } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { EmptyState } from "@buildx/ui/blocks/states";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Badge } from "@buildx/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@buildx/ui/components/card";
import { Mail, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage() {
  const access = await requireAccess();
  const supabase = await createClient();
  const [membershipsResult, invitesResult] = await Promise.all([
    supabase
      .from("team_members")
      .select("team_id, profile_id, role")
      .eq("profile_id", access.userId),
    supabase
      .from("team_invites")
      .select("id, token, email, team_id, project_id, expires_at")
      .eq("email", access.email)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ]);
  if (membershipsResult.error) throw membershipsResult.error;
  if (invitesResult.error) throw invitesResult.error;

  const teamIds = [...new Set(membershipsResult.data.map((membership) => membership.team_id))];
  const memberProfileIds = [...new Set(membershipsResult.data.map((member) => member.profile_id))];
  const inviteTeamIds = [...new Set(invitesResult.data.map((invite) => invite.team_id))];
  const allTeamIds = [...new Set([...teamIds, ...inviteTeamIds])];
  const [teamsResult, projectsResult, profilesResult] = await Promise.all([
    allTeamIds.length
      ? supabase.from("teams").select("id, name, slug").in("id", allTeamIds)
      : Promise.resolve({ data: [], error: null }),
    teamIds.length
      ? supabase
          .from("projects")
          .select("id, title, team_id")
          .in("team_id", teamIds)
      : Promise.resolve({ data: [], error: null }),
    memberProfileIds.length
      ? supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", memberProfileIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (teamsResult.error) throw teamsResult.error;
  if (projectsResult.error) throw projectsResult.error;
  if (profilesResult.error) throw profilesResult.error;

  const teamsById = new Map((teamsResult.data ?? []).map((team) => [team.id, team]));
  const namesByProfileId = new Map(
    (profilesResult.data ?? []).map((profile) => [profile.id, profile.full_name ?? "Student"]),
  );
  const projectsByTeam = new Map<string, { id: string; title: string }[]>();
  for (const project of projectsResult.data ?? []) {
    if (!project.team_id) continue;
    const items = projectsByTeam.get(project.team_id) ?? [];
    items.push({ id: project.id, title: project.title });
    projectsByTeam.set(project.team_id, items);
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Teams"
        description="Your team memberships and invitations."
        breadcrumbs={[{ label: "Teams" }]}
      />

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Your teams</h2>
        {membershipsResult.data.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {membershipsResult.data.map((membership) => {
              const team = teamsById.get(membership.team_id);
              return (
                <Card key={membership.team_id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle>{team?.name ?? "Team"}</CardTitle>
                        <CardDescription>{team?.slug ? `/${team.slug}` : "BuildX team"}</CardDescription>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {membership.role}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground mb-2 text-xs font-medium">Members</p>
                    <ul className="mb-4 grid gap-1 text-sm">
                      {membershipsResult.data
                        .filter((member) => member.team_id === membership.team_id)
                        .map((member) => (
                          <li key={member.profile_id} className="flex justify-between gap-2">
                            <span>{namesByProfileId.get(member.profile_id) ?? "Student"}</span>
                            <span className="text-muted-foreground capitalize">{member.role}</span>
                          </li>
                        ))}
                    </ul>
                    {projectsByTeam.get(membership.team_id)?.length ? (
                      <ul className="grid gap-1 text-sm">
                        {projectsByTeam.get(membership.team_id)?.map((project) => (
                          <li key={project.id}>
                            <Link className="text-primary hover:underline" href={`/projects/${project.id}`}>
                              {project.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground text-sm">No projects for this team.</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="No team memberships yet"
            description="Create a team project or accept an invitation to get started."
            action={
              <Link className="text-primary text-sm underline" href="/projects/new">
                Create a team project
              </Link>
            }
          />
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Pending invitations</h2>
        {invitesResult.data.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {invitesResult.data.map((invite) => {
              const team = teamsById.get(invite.team_id);
              const expired = new Date(invite.expires_at) < new Date();
              return (
                <li key={invite.id}>
                  <Card>
                    <CardHeader>
                      <CardTitle>{team?.name ?? "Team invitation"}</CardTitle>
                      <CardDescription>
                        Sent to {invite.email}
                        {expired ? " · Expired" : ""}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Link
                        className="text-primary inline-flex items-center gap-1.5 text-sm underline"
                        href={`/invites/${invite.token}`}
                      >
                        <Mail className="size-4" aria-hidden />
                        Review invitation
                      </Link>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">You have no pending invitations.</p>
        )}
      </section>
    </div>
  );
}
