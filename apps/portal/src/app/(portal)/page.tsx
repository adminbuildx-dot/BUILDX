"use client";

import { NeedsAttention, ProjectPipeline } from "@/components/home/work-summary";
import { EmptyState } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ExploreFilters, type ExploreFilterState } from "@/components/projects/explore-filters";
import { PortalProjectCard } from "@/components/projects/portal-project-card";
import { useStudentStore } from "@/lib/student-store";
import { formatDate, formatDateTime, slugify } from "@/lib/utils";
import {
  ArrowRight,
  Award,
  CalendarDays,
  Compass,
  FilePlus2,
  FolderKanban,
  Headset,
  LifeBuoy,
  Plus,
  SearchX,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

export default function HomePage() {
  const { state, taxonomy } = useStudentStore();
  const [filters, setFilters] = useState<ExploreFilterState>({
    q: "",
    department: "",
    category: "",
    tech: "",
    kind: "",
    sort: "newest",
  });

  const myProjects = useMemo(
    () =>
      state.projects.filter(
        (p) => p.ownerId === state.viewer.id || p.members.some((m) => m.id === state.viewer.id),
      ),
    [state.projects, state.viewer.id],
  );

  const verifiedAll = useMemo(
    () => state.projects.filter((p) => ["approved", "published", "featured"].includes(p.status)),
    [state.projects],
  );

  const showcaseItems = useMemo(() => {
    const qLower = filters.q.trim().toLowerCase();
    return verifiedAll
      .filter((p) => {
        if (filters.department && p.departmentCode !== filters.department) return false;
        if (filters.category && !p.tags.some((t) => t.slug === filters.category)) return false;
        if (filters.tech && !p.techs.some((t) => slugify(t) === filters.tech)) return false;
        if (qLower) {
          const hay = `${p.title} ${p.tagline} ${p.problem} ${p.techs.join(" ")}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      })
      .slice(0, 6);
  }, [verifiedAll, filters]);

  const firstName = state.viewer.fullName.trim().split(/\s+/)[0] || "Maker";

  return (
    <div className="grid min-w-0 gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Hello, {firstName}</h1>
          <p className="text-muted-foreground text-sm">
            {myProjects.length === 0
              ? "You have no projects yet. Upload one to get it verified and listed on campus."
              : "Here is where your projects stand."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="md:hidden">
            <Link href="/projects/new">
              <Plus className="size-4" aria-hidden /> Upload project
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/explore">
              <Compass className="size-4" aria-hidden /> Discover
            </Link>
          </Button>
        </div>
      </header>

      <NeedsAttention projects={myProjects} />
      <ProjectPipeline projects={myProjects} />

      {/* Verified Projects Section (Full Width) */}
      <section aria-labelledby="verified-projects-heading" className="grid min-w-0 gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="verified-projects-heading" className="text-lg font-semibold tracking-tight">
              Verified Projects
            </h2>
            <p className="text-muted-foreground text-sm">
              Approved and published student projects across campus.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/explore">
              View all <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>

        <ExploreFilters
          showKindAndSort={false}
          departments={taxonomy.departments.map((d) => ({
            value: d.code,
            label: `${d.code} — ${d.name}`,
          }))}
          categories={taxonomy.categories.map((c) => ({ value: c.slug, label: c.name }))}
          techStacks={taxonomy.techStacks.map((t) => ({ value: t.slug, label: t.name }))}
          value={filters}
          onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        />

        {showcaseItems.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No verified projects match"
            description="Try another filter or explore all projects."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setFilters({
                    q: "",
                    department: "",
                    category: "",
                    tech: "",
                    kind: "",
                    sort: "newest",
                  })
                }
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {showcaseItems.map((project) => (
              <PortalProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Events (Placed below Verified Projects) */}
      <section
        aria-labelledby="upcoming-events-heading"
        className="grid min-w-0 gap-4 border-t pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="upcoming-events-heading"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight"
            >
              <CalendarDays className="text-primary size-5" aria-hidden />
              Upcoming Events
            </h2>
            <p className="text-muted-foreground text-sm">
              Workshops, hackathons, and campus demo days open for RSVP.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/events">
              View all <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>

        {state.events.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No upcoming events"
            description="Check back soon for upcoming workshops and campus showcases."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.events.slice(0, 3).map((ev) => (
              <Card key={ev.id} className="hover:border-accent-brand/40 transition-colors">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="capitalize">
                      {ev.type.replace("_", " ")}
                    </Badge>
                    {ev.myRegistration?.status === "registered" ? (
                      <Badge variant="success">Registered</Badge>
                    ) : null}
                  </div>
                  <CardTitle className="mt-2 text-base">
                    <Link href="/events" className="hover:underline">
                      {ev.title}
                    </Link>
                  </CardTitle>
                  <CardDescription className="line-clamp-2">{ev.summary}</CardDescription>
                </CardHeader>
                <CardContent className="text-muted-foreground text-xs">
                  {formatDateTime(ev.startsAt)}
                  {ev.venue ? ` · ${ev.venue}` : ev.isOnline ? " · Online" : ""}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Recent Certificates (Placed below Upcoming Events) */}
      <section
        aria-labelledby="recent-certificates-heading"
        className="grid min-w-0 gap-4 border-t pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="recent-certificates-heading"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight"
            >
              <Award className="text-primary size-5" aria-hidden />
              Recent Certificates
            </h2>
            <p className="text-muted-foreground text-sm">
              Your verified Build-X credentials and awards.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/certificates">
              View all <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>

        {state.certificates.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No certificates yet"
            description="Earn verifiable credentials by shipping verified projects and participating in campus events."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.certificates.slice(0, 3).map((cert) => (
              <Link
                key={cert.id}
                href="/certificates"
                className="bg-card shadow-card hover:border-accent-brand/40 block rounded-xl border p-4 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg">
                    <Award className="size-4" aria-hidden />
                  </span>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {cert.code}
                  </Badge>
                </div>
                <p className="mt-3 truncate text-sm font-semibold">{cert.title}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  Issued {formatDate(cert.issuedAt)}
                  {cert.projectTitle ? ` · ${cert.projectTitle}` : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Quick Actions (Placed below Recent Certificates) */}
      <section aria-labelledby="quick-actions-heading" className="grid min-w-0 gap-4 border-t pt-6">
        <div>
          <h2 id="quick-actions-heading" className="text-lg font-semibold tracking-tight">
            Quick Actions
          </h2>
          <p className="text-muted-foreground text-sm">
            Jump straight into building, collaborating, or getting support.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
            <Link href="/projects/new">
              <FilePlus2 className="text-accent-brand size-5 shrink-0" aria-hidden />
              <div className="text-left">
                <p className="text-sm font-semibold">Upload a Project</p>
                <p className="text-muted-foreground text-xs font-normal">Submit for verification</p>
              </div>
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
            <Link href="/projects">
              <FolderKanban className="text-accent-brand size-5 shrink-0" aria-hidden />
              <div className="text-left">
                <p className="text-sm font-semibold">Your Projects</p>
                <p className="text-muted-foreground text-xs font-normal">
                  Manage drafts &amp; builds
                </p>
              </div>
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
            <Link href="/projects/new?mode=guidance">
              <LifeBuoy className="text-accent-brand size-5 shrink-0" aria-hidden />
              <div className="text-left">
                <p className="text-sm font-semibold">Request Guidance</p>
                <p className="text-muted-foreground text-xs font-normal">Ask campus mentors</p>
              </div>
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4">
            <Link href="/help">
              <Headset className="text-accent-brand size-5 shrink-0" aria-hidden />
              <div className="text-left">
                <p className="text-sm font-semibold">Help &amp; Support</p>
                <p className="text-muted-foreground text-xs font-normal">Raise a support ticket</p>
              </div>
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
