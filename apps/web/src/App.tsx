import React, { useCallback, useEffect, useState } from "react";
import { DarkFooter } from "./components/DarkFooter";
import { projectPath } from "./components/ProjectCard";
import { PublicHeader } from "./components/PublicHeader";
import { Announcement } from "./components/landing/Announcement";
import { LaunchMoment } from "./components/landing/LaunchMoment";
import { AssistantWidget } from "./components/support/AssistantWidget";
import { LandingPage } from "./pages/LandingPage";
import { LaunchPage } from "./pages/LaunchPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { ProjectDetailsPage } from "./pages/ProjectDetailsPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { loadPublicProjects } from "./services/publicProjectsService";
import type { AppRoute, NavigateOptions, Project } from "./types";

const SITE = "BuildX";
const SECTIONS = ["about", "projects", "team", "contact"];

/**
 * Everything that needs an account lives in the student portal, and this site never asks for a
 * password. Addresses such as /login are sent there by vercel.json before this app loads; these
 * cover links followed inside the app.
 */
const PORTAL_PATHS: Partial<Record<AppRoute, string>> = { login: "/login", signup: "/signup" };

function portalUrl(path: string): string {
  const base =
    import.meta.env.VITE_PORTAL_URL?.trim() ||
    (import.meta.env.DEV ? "http://localhost:3001" : "https://app.buildxsvce.me");
  return new URL(path, base).toString();
}

type Place = { route: AppRoute; projectId?: string; section?: string };

function readAddress(): Place {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const hash = window.location.hash.slice(1);
  if (path === "/about" || path === "/contact") return { route: "landing", section: path.slice(1) };
  if (path === "/projects" || path === "/explore") return { route: "projects" };
  if (path.startsWith("/projects/")) {
    try {
      return { route: "project", projectId: decodeURIComponent(path.slice("/projects/".length)) };
    } catch {
      return { route: "projects" };
    }
  }
  if (path === "/privacy") return { route: "privacy" };
  if (path === "/launch") return { route: "launch" };
  return { route: "landing", section: SECTIONS.includes(hash) ? hash : undefined };
}

function addressOf({ route, projectId, section }: Place): string {
  if (route === "projects") return "/projects";
  if (route === "project" && projectId) return projectPath(projectId);
  if (route === "privacy") return "/privacy";
  return section ? `/#${section}` : "/";
}

export default function App() {
  const [place, setPlace] = useState<Place>(readAddress);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadPublicProjects()
      .then((items) => {
        if (!cancelled) setProjects(items);
      })
      .catch(() => {
        if (!cancelled) setError("Projects could not be loaded. Check your connection.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setError(null);
    setLoading(true);
    setAttempt((count) => count + 1);
  };

  useEffect(() => {
    const onPopState = () => setPlace(readAddress());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((route: AppRoute, options: NavigateOptions = {}) => {
    const portalPath = PORTAL_PATHS[route];
    if (portalPath) {
      window.location.assign(portalUrl(portalPath));
      return;
    }
    const next: Place = {
      route,
      projectId: options.projectId,
      section: route === "landing" ? options.scrollToSection : undefined,
    };
    window.history.pushState(null, "", addressOf(next));
    setPlace(next);
    if (!next.section) window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  // Projects and roles arrive after the page opens and push the later sections down, so keep the
  // chosen section in place for a moment, unless the visitor starts scrolling.
  useEffect(() => {
    if (place.route !== "landing" || !place.section) return;
    const { section } = place;
    const settle = () =>
      document.getElementById(section)?.scrollIntoView({ block: "start", behavior: "instant" });
    const timer = window.setTimeout(
      () => document.getElementById(section)?.scrollIntoView({ block: "start" }),
      60,
    );
    let height = document.body.scrollHeight;
    const observer = new ResizeObserver(() => {
      if (document.body.scrollHeight === height) return;
      height = document.body.scrollHeight;
      settle();
    });
    observer.observe(document.body);
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
    const end = window.setTimeout(() => observer.disconnect(), 4_000);
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    events.forEach((name) => window.addEventListener(name, stop, { once: true, passive: true }));
    return () => {
      stop();
      window.clearTimeout(end);
      events.forEach((name) => window.removeEventListener(name, stop));
    };
  }, [place]);

  const project =
    place.route === "project" ? projects.find((item) => item.id === place.projectId) : undefined;
  const title =
    place.route === "project"
      ? project?.title
      : { projects: "Student projects", privacy: "Privacy", launch: "Launch" }[
          place.route as string
        ];
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : `${SITE} | Student projects at SVCE`;
  }, [title]);

  const openProject = (projectId: string) => navigate("project", { projectId });

  if (place.route === "launch") return <LaunchPage />;
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Announcement />
      <PublicHeader
        currentRoute={place.route}
        activeAnchor={place.section ?? null}
        onNavigate={navigate}
      />
      <main className="flex-1">
        {place.route === "privacy" ? (
          <PrivacyPage />
        ) : place.route === "projects" ? (
          <ProjectsPage
            projects={projects}
            loading={loading}
            error={error}
            onRetry={retry}
            onOpen={openProject}
          />
        ) : place.route === "project" ? (
          <ProjectDetailsPage
            project={project}
            loading={loading}
            error={error}
            onRetry={retry}
            onBack={() => navigate("projects")}
          />
        ) : (
          <LandingPage
            projects={projects}
            projectsLoading={loading}
            projectsError={error}
            onRetryProjects={retry}
            onNavigate={navigate}
            onOpenProject={openProject}
          />
        )}
      </main>
      {place.route === "landing" ? <AssistantWidget /> : null}
      <LaunchMoment onSignUp={() => navigate("signup")} />
      <DarkFooter onNavigate={navigate} />
    </div>
  );
}
