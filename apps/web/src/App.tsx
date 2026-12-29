import React, { useCallback, useEffect, useState } from "react";
import { AiAssistantWidget } from "./components/support/AiAssistantWidget";
import { DarkFooter } from "./components/DarkFooter";
import { PublicHeader } from "./components/PublicHeader";
import { ToastContainer } from "./components/ToastContainer";
import {
  fetchPublicFaqs,
  loadPublicProjects,
  type PublicFaq,
} from "./services/publicProjectsService";
import { ExploreDiscoveryPage } from "./pages/ExploreDiscoveryPage";
import { LandingPage } from "./pages/LandingPage";
import { ProjectDetailsPage } from "./pages/ProjectDetailsPage";
import { ProjectsDirectoryPage } from "./pages/ProjectsDirectoryPage";
import {
  AppRoute,
  DepartmentCode,
  Project,
  ProjectCategory,
  ToastMessage,
  UserProfile,
} from "./types";
import { useSiteAccess } from "./lib/site-access";
import { buildProjectsSearchString, parseProjectFiltersFromSearch } from "./utils/urlFilters";

/** Everything that needs an account lives in the student portal. This site never asks for a password. */
const PORTAL_ROUTES: Partial<Record<AppRoute, string>> = {
  login: "/login",
  signup: "/signup",
  dashboard: "/",
  upload: "/projects/new",
  "guidance-request": "/",
  notifications: "/notifications",
  profile: "/profile",
  "my-projects": "/projects",
  "guidance-requests": "/",
  following: "/network",
  followers: "/network",
  "edit-profile": "/settings/profile",
  "change-password": "/settings",
};

const PUBLIC_VISITOR: UserProfile = {
  id: "",
  name: "",
  username: "",
  rollNo: "",
  email: "",
  department: "CSE",
  year: "",
  bio: "",
  githubUrl: "",
  linkedinUrl: "",
  portfolioUrl: "",
  avatarUrl: "",
  skills: [],
  verified: false,
  followersCount: 0,
  followingCount: 0,
  verificationScore: 0,
};

interface ParsedLocation {
  route: AppRoute;
  projectId?: string;
  scrollToSection?: string | null;
  filters?: {
    departments: DepartmentCode[];
    categories: ProjectCategory[];
    query: string;
    sort: "views" | "likes" | "score";
  };
}

function parseBrowserLocation(pathname: string, search: string, hash: string): ParsedLocation {
  const cleanPath =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname || "/";
  const params = new URLSearchParams(search);
  const hashClean = hash.replace(/^#/, "");

  if (cleanPath === "/" || cleanPath === "") {
    const section =
      hashClean === "projects" ||
      hashClean === "about" ||
      hashClean === "team" ||
      hashClean === "contact"
        ? hashClean
        : null;
    return { route: "landing", scrollToSection: section };
  }

  if (cleanPath === "/about") {
    return { route: "landing", scrollToSection: "about" };
  }

  if (cleanPath === "/contact") {
    return { route: "landing", scrollToSection: "contact" };
  }

  if (cleanPath === "/explore") {
    return {
      route: "explore",
      filters: parseProjectFiltersFromSearch(search),
    };
  }

  if (cleanPath === "/projects") {
    return {
      route: "projects",
      filters: parseProjectFiltersFromSearch(search),
    };
  }

  if (cleanPath.startsWith("/projects/")) {
    const id = decodeURIComponent(cleanPath.slice("/projects/".length));
    if (id) {
      return { route: "project-details", projectId: id };
    }
    return { route: "projects", filters: parseProjectFiltersFromSearch(search) };
  }

  if (cleanPath === "/login") {
    return { route: "login" };
  }

  if (cleanPath === "/signup") {
    return { route: "signup" };
  }

  if (cleanPath === "/home" || cleanPath === "/dashboard") {
    return { route: "dashboard" };
  }

  if (cleanPath === "/upload") {
    const mode = params.get("mode");
    return { route: mode === "guidance" ? "guidance-request" : "upload" };
  }

  if (cleanPath === "/notifications") {
    return { route: "notifications" };
  }

  if (cleanPath === "/profile") {
    return { route: "profile" };
  }

  if (cleanPath === "/profile/projects") {
    return { route: "my-projects" };
  }

  if (cleanPath === "/profile/guidance") {
    return { route: "guidance-requests" };
  }

  if (cleanPath === "/profile/network") {
    const tab = params.get("tab");
    return { route: tab === "followers" ? "followers" : "following" };
  }

  if (cleanPath === "/profile/settings") {
    const section = params.get("section");
    return { route: section === "password" ? "change-password" : "edit-profile" };
  }

  return { route: "landing" };
}

function portalUrl(path: string): string {
  const base =
    import.meta.env.VITE_PORTAL_URL?.trim() ||
    (import.meta.env.DEV ? "http://localhost:3001" : "https://app.buildxsvce.me");
  return new URL(path, base).toString();
}

function buildPathForRoute(
  nextRoute: AppRoute,
  options?: {
    projectId?: string;
    scrollToSection?: string;
    filters?: {
      departments?: DepartmentCode[];
      categories?: ProjectCategory[];
      query?: string;
      sort?: "views" | "likes" | "score";
    };
  },
): string {
  switch (nextRoute) {
    case "landing":
      if (options?.scrollToSection === "about") return "/about";
      if (options?.scrollToSection === "projects") return "/#projects";
      if (options?.scrollToSection === "contact") return "/#contact";
      return "/";
    case "explore":
      return "/explore";
    case "projects":
      return `/projects${buildProjectsSearchString(options?.filters ?? {})}`;
    case "project-details":
      return options?.projectId
        ? `/projects/${encodeURIComponent(options.projectId)}`
        : "/projects";
    case "contact":
      return "/#contact";
    default:
      return "/";
  }
}

export default function App() {
  const { portalOpen } = useSiteAccess();
  const [route, setRoute] = useState<AppRoute>("landing");
  const [prevRoute, setPrevRoute] = useState<AppRoute>("landing");
  const [activeAnchor, setActiveAnchor] = useState<string | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [publicProjectsLoading, setPublicProjectsLoading] = useState(true);
  const [publicProjectsError, setPublicProjectsError] = useState<string | null>(null);
  const [publicProjectsRetry, setPublicProjectsRetry] = useState(0);
  const [publicFaqs, setPublicFaqs] = useState<PublicFaq[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    setPublicProjectsLoading(true);
    setPublicProjectsError(null);
    void loadPublicProjects()
      .then((loadedProjects) => {
        if (cancelled) return;
        setProjects(loadedProjects);
        setSelectedProjectId((current) => current || loadedProjects[0]?.id || "");
        setPublicProjectsLoading(false);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setProjects([]);
          setPublicProjectsError(
            error instanceof Error ? error.message : "Could not load approved projects.",
          );
          setPublicProjectsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [publicProjectsRetry]);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicFaqs()
      .then((faqs) => {
        if (!cancelled) setPublicFaqs(faqs);
      })
      .catch(() => {
        if (!cancelled) setPublicFaqs([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Directory URL-synced filter state
  const [dirFilterDepts, setDirFilterDepts] = useState<DepartmentCode[]>([]);
  const [dirFilterCats, setDirFilterCats] = useState<ProjectCategory[]>([]);
  const [dirSearch, setDirSearch] = useState<string>("");
  const [dirSort, setDirSort] = useState<"views" | "likes" | "score">("views");
  const [dirSyncKey, setDirSyncKey] = useState<number>(0);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (title: string, description?: string, variant: ToastMessage["variant"] = "success") => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  const scrollToElement = useCallback((sectionId: string) => {
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 80);
  }, []);

  const applyLocationToState = useCallback(
    (pathname: string, search: string, hash: string) => {
      const parsed = parseBrowserLocation(pathname, search, hash);
      const portalPath = PORTAL_ROUTES[parsed.route];
      if (portalPath) {
        window.location.replace(portalUrl(portalPath));
        return;
      }

      if (parsed.route === "projects" || parsed.route === "explore") {
        const filters = parsed.filters ?? parseProjectFiltersFromSearch(search);
        setDirFilterDepts(filters.departments);
        setDirFilterCats(filters.categories);
        setDirSearch(filters.query);
        setDirSort(filters.sort);
        setDirSyncKey((k) => k + 1);
      }

      if (parsed.route === "project-details" && parsed.projectId) {
        setSelectedProjectId(parsed.projectId);
      }

      setRoute(parsed.route);
      setActiveAnchor(parsed.scrollToSection ?? null);

      if (parsed.scrollToSection) {
        scrollToElement(parsed.scrollToSection);
      }
    },
    [scrollToElement],
  );

  // Read the address on load and when going back or forward.
  useEffect(() => {
    const apply = () =>
      applyLocationToState(window.location.pathname, window.location.search, window.location.hash);
    apply();
    window.addEventListener("popstate", apply);
    return () => window.removeEventListener("popstate", apply);
  }, [applyLocationToState]);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: {
        projectId?: string;
        filterDept?: DepartmentCode | null;
        filterCat?: ProjectCategory | null;
        searchQuery?: string;
        scrollToSection?: string;
      },
    ) => {
      const normalizedRoute: AppRoute = nextRoute === "contact" ? "landing" : nextRoute;
      const effectiveScrollSection = nextRoute === "contact" ? "contact" : options?.scrollToSection;

      const portalPath = PORTAL_ROUTES[normalizedRoute];
      if (portalPath) {
        if (!portalOpen) {
          addToast("Opening soon", "Student accounts are not open yet.", "info");
          return;
        }
        window.location.assign(portalUrl(portalPath));
        return;
      }

      // Directory pre-filters
      let dirFiltersPayload:
        | {
            departments?: DepartmentCode[];
            categories?: ProjectCategory[];
            query?: string;
            sort?: "views" | "likes" | "score";
          }
        | undefined;

      if (normalizedRoute === "projects" || normalizedRoute === "explore") {
        const nextDepts = options?.filterDept ? [options.filterDept] : [];
        const nextCats = options?.filterCat ? [options.filterCat] : [];
        const nextQuery = options?.searchQuery ?? "";
        setDirFilterDepts(nextDepts);
        setDirFilterCats(nextCats);
        setDirSearch(nextQuery);
        setDirSort("views");
        setDirSyncKey((k) => k + 1);
        dirFiltersPayload = {
          departments: nextDepts,
          categories: nextCats,
          query: nextQuery,
          sort: "views",
        };
      }

      if (options?.projectId) {
        setSelectedProjectId(options.projectId);
      }

      const nextUrl = buildPathForRoute(normalizedRoute, {
        projectId: options?.projectId,
        scrollToSection: effectiveScrollSection,
        filters: dirFiltersPayload,
      });

      window.history.pushState(null, "", nextUrl);
      setPrevRoute(route);
      setRoute(normalizedRoute);
      setActiveAnchor(effectiveScrollSection ?? null);

      if (effectiveScrollSection) {
        scrollToElement(effectiveScrollSection);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [route, scrollToElement, portalOpen, addToast],
  );

  // Sync ProjectsDirectory or Explore filter changes cleanly into URL query params
  const handleSyncDirectoryUrl = useCallback(
    (filters: {
      departments: DepartmentCode[];
      categories: ProjectCategory[];
      query: string;
      sort: "views" | "likes" | "score";
    }) => {
      if (route !== "projects") return;
      const nextUrl = `/projects${buildProjectsSearchString(filters)}`;
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    },
    [route],
  );

  const handleSyncExploreUrl = useCallback(
    (filters: {
      departments: DepartmentCode[];
      categories: ProjectCategory[];
      query: string;
      sort: "views" | "likes" | "score";
    }) => {
      if (route !== "explore") return;
      const nextUrl = `/explore${buildProjectsSearchString(filters)}`;
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    },
    [route],
  );

  // Public project cards open real public project details without authentication.
  const handleOpenProject = useCallback(
    (project: Project) => {
      navigate("project-details", { projectId: project.id });
    },
    [navigate],
  );

  /** Liking, saving and commenting need an account. */
  const openPortal = () => navigate("login");

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0];

  const renderPage = () => {
    if (route === "landing") {
      return (
        <LandingPage
          projects={projects}
          projectsLoading={publicProjectsLoading}
          projectsError={publicProjectsError}
          onRetryProjects={() => setPublicProjectsRetry((value) => value + 1)}
          faqs={publicFaqs}
          isAuthenticated={false}
          onNavigate={navigate}
          onOpenProject={handleOpenProject}
          onToast={(t, d) => addToast(t, d)}
        />
      );
    }

    if (route === "projects") {
      return (
        <ProjectsDirectoryPage
          key={`dir-${dirSyncKey}`}
          projects={projects}
          isAuthenticated={false}
          initialDepartments={dirFilterDepts}
          initialCategories={dirFilterCats}
          initialSearch={dirSearch}
          initialSort={dirSort}
          onSyncUrlFilters={handleSyncDirectoryUrl}
          onNavigate={navigate}
          onOpenProject={handleOpenProject}
          onToggleBookmark={openPortal}
        />
      );
    }

    if (route === "project-details") {
      return (
        <ProjectDetailsPage
          project={activeProject}
          currentUser={PUBLIC_VISITOR}
          projectComments={[]}
          onBack={() =>
            navigate(
              prevRoute === "project-details" || prevRoute === "explore" ? "projects" : prevRoute,
            )
          }
          onNavigate={navigate}
          onToggleBookmark={openPortal}
          onToggleFollowProject={openPortal}
          onToggleLikeProject={openPortal}
          onToggleFollowMember={openPortal}
          onPostComment={() => ({
            ok: false,
            error: "Sign in to the student portal to join the discussion.",
          })}
          onToggleCommentLike={openPortal}
          onEditComment={() => ({ ok: false })}
          onDeleteComment={openPortal}
          onReportComment={openPortal}
          onToast={(t, d) => addToast(t, d)}
        />
      );
    }

    if (route === "explore") {
      return (
        <ExploreDiscoveryPage
          key={`explore-${dirSyncKey}`}
          projects={projects}
          initialDepartment={dirFilterDepts[0] ?? null}
          initialCategory={dirFilterCats[0] ?? null}
          initialSearch={dirSearch}
          initialSort={dirSort}
          onSyncExploreUrl={handleSyncExploreUrl}
          onNavigate={navigate}
          onOpenProject={handleOpenProject}
        />
      );
    }

    return null;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F7FC]">
      <PublicHeader currentRoute={route} activeAnchor={activeAnchor} onNavigate={navigate} />

      <main className="flex-1">{renderPage()}</main>

      {route === "landing" ? <AiAssistantWidget /> : null}

      <DarkFooter
        isAuthenticated={false}
        onNavigate={navigate}
        onToast={(t, d) => addToast(t, d, "info")}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
