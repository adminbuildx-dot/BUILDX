import { requireAccess } from "@buildx/auth/server";
import { listMyProjects } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatCard } from "@buildx/ui/blocks/stat-card";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { initials } from "@/lib/utils";
import { Award, Briefcase, FolderKanban, GitBranch, Mail, Rocket } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const metadata: Metadata = { title: "My profile" };

function safeExternalUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default async function ProfilePage() {
  const access = await requireAccess();
  const supabase = await createClient();
  const [
    { data: profile, error: profileError },
    projects,
    { count: certificateCount, error: certificateError },
    { data: skillLinks, error: skillsError },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, full_name, handle, department_id, graduation_year, github_url, linkedin_url, bio, avatar_url, visibility, open_to_collab, onboarded_at",
      )
      .eq("id", access.userId)
      .maybeSingle(),
    listMyProjects(supabase, access.userId),
    supabase
      .from("certificates")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", access.userId),
    supabase.from("profile_skills").select("skill_id").eq("profile_id", access.userId),
  ]);

  if (profileError) throw profileError;
  if (certificateError) throw certificateError;
  if (skillsError) throw skillsError;
  if (!profile) notFound();
  if (!profile.onboarded_at) redirect("/onboarding");

  const [departmentResult, skillsResult] = await Promise.all([
    profile.department_id
      ? supabase
          .from("departments")
          .select("code, name")
          .eq("id", profile.department_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    skillLinks?.length
      ? supabase
          .from("skills")
          .select("id, name")
          .in(
            "id",
            skillLinks.map((skill) => skill.skill_id),
          )
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (departmentResult.error) throw departmentResult.error;
  if (skillsResult.error) throw skillsResult.error;
  const liveProjects = projects.filter(
    (project) => project.status === "published" || project.status === "featured",
  );
  const fullName = profile.full_name ?? access.email;
  const githubUrl = safeExternalUrl(profile.github_url);
  const linkedinUrl = safeExternalUrl(profile.linkedin_url);

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader
        title="My profile"
        description="Your verified BuildX student identity and work."
        actions={
          <Button asChild size="sm">
            <Link href="/settings/profile">Edit profile</Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="grid gap-6 pt-6 sm:grid-cols-[auto_1fr]">
          <Avatar className="size-24">
            {profile.avatar_url ? <AvatarImage src={profile.avatar_url} alt={fullName} /> : null}
            <AvatarFallback className="text-2xl">{initials(fullName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-2xl font-semibold tracking-tight">{fullName}</h2>
                <p className="text-muted-foreground text-sm">
                  @{profile.handle}
                  {departmentResult.data
                    ? ` · ${departmentResult.data.code} — ${departmentResult.data.name}`
                    : ""}
                  {profile.graduation_year ? ` · Class of ${profile.graduation_year}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.open_to_collab ? (
                  <Badge variant="success">Open to collaborate</Badge>
                ) : null}
                <Badge variant="outline" className="capitalize">
                  {profile.visibility} visibility
                </Badge>
              </div>
            </div>

            <p className="text-sm leading-relaxed">
              {profile.bio || "Add a short bio to tell others what you are building."}
            </p>
            <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
              <Mail className="size-3.5" aria-hidden />
              {access.email}
            </span>

            {skillsResult.data?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {skillsResult.data.map((skill) => (
                  <Badge key={skill.id} variant="secondary">
                    {skill.name}
                  </Badge>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              {githubUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={githubUrl} target="_blank" rel="noopener noreferrer">
                    <GitBranch className="size-3.5" aria-hidden /> GitHub
                  </a>
                </Button>
              ) : null}
              {linkedinUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={linkedinUrl} target="_blank" rel="noopener noreferrer">
                    <Briefcase className="size-3.5" aria-hidden /> LinkedIn
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Projects" value={projects.length} icon={FolderKanban} />
        <StatCard label="Published" value={liveProjects.length} icon={Rocket} />
        <StatCard label="Certificates" value={certificateCount ?? 0} icon={Award} />
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base">Recent projects</CardTitle>
            <Link href="/projects" className="text-primary text-xs hover:underline">
              View all
            </Link>
          </div>
          <CardDescription>Projects you own or collaborate on.</CardDescription>
        </CardHeader>
        <CardContent>
          {projects.length ? (
            <ul className="grid gap-2.5">
              {projects.slice(0, 4).map((project) => (
                <li key={project.id}>
                  <Link
                    href={`/projects/${project.id}`}
                    className="hover:bg-accent flex items-center justify-between gap-2 rounded-lg border p-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{project.title}</p>
                      <p className="text-muted-foreground truncate text-xs">{project.tagline}</p>
                    </div>
                    <StatusBadge status={project.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">
              No projects yet. <Link className="underline" href="/projects/new">Create one</Link>.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
