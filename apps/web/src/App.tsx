import React, { useCallback, useEffect, useState } from "react";
import { AuthRequiredModal } from "./components/AuthRequiredModal";
import { DarkFooter } from "./components/DarkFooter";
import { DashboardHeader } from "./components/DashboardHeader";
import { PublicHeader } from "./components/PublicHeader";
import { StudentSpaceLayout } from "./components/StudentSpaceLayout";
import { ToastContainer } from "./components/ToastContainer";
import {
  INITIAL_GUIDANCE_REQUESTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PEERS,
  INITIAL_PROJECTS,
  INITIAL_USER_PROFILE,
} from "./data/mockData";
import { AuthSuitePage } from "./pages/AuthSuitePage";
import { ConnectionsPage } from "./pages/ConnectionsPage";
import { DashboardHomePage } from "./pages/DashboardHomePage";
import { EditProfilePage } from "./pages/EditProfilePage";
import { ExploreDiscoveryPage } from "./pages/ExploreDiscoveryPage";
import { GuidanceRequestsPage } from "./pages/GuidanceRequestsPage";
import { LandingPage } from "./pages/LandingPage";
import { MyProjectsPage } from "./pages/MyProjectsPage";
import { NotificationsHubPage } from "./pages/NotificationsHubPage";
import { ProjectDetailsPage } from "./pages/ProjectDetailsPage";
import { ProjectsDirectoryPage } from "./pages/ProjectsDirectoryPage";
import { StudentProfilePage } from "./pages/StudentProfilePage";
import { UploadAndGuidancePage } from "./pages/UploadAndGuidancePage";
import {
  applyDeleteComment,
  applyEditComment,
  applyReportComment,
  applyToggleLike,
  buildNewCommentRecord,
  formatStudentCommentIdentity,
  getProjectRoleBadge,
  loadAllPrototypeComments,
  persistPrototypeComments,
} from "./services/discussionService";
import {
  AppRoute,
  CommentReportReason,
  DepartmentCode,
  GuidanceRequest,
  NotificationItem,
  PeerConnection,
  Project,
  ProjectCategory,
  ProjectComment,
  ToastMessage,
  UserProfile,
} from "./types";
import { buildProjectsSearchString, parseProjectFiltersFromSearch } from "./utils/urlFilters";

const AUTH_STORAGE_KEY = "buildx_authenticated_session_v1";

const STUDENT_SPACE_ROUTES: AppRoute[] = [
  "profile",
  "my-projects",
  "guidance-requests",
  "following",
  "followers",
  "edit-profile",
  "change-password",
];

const PROTECTED_ROUTES: AppRoute[] = [
  "dashboard",
  "project-details",
  "upload",
  "guidance-request",
  "notifications",
  ...STUDENT_SPACE_ROUTES,
];

interface ParsedLocation {
  route: AppRoute;
  projectId?: string;
  scrollToSection?: string | null;
  redirectTarget?: string | null;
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
    return {
      route: "login",
      redirectTarget: params.get("redirect"),
    };
  }

  if (cleanPath === "/signup") {
    return {
      route: "signup",
      redirectTarget: params.get("redirect"),
    };
  }

  if (cleanPath === "/home" || cleanPath === "/dashboard") {
    return { route: "dashboard" };
  }

  if (cleanPath === "/upload") {
    const mode = params.get("mode");
    return {
      route: mode === "guidance" ? "guidance-request" : "upload",
      projectId: params.get("edit") ?? undefined,
    };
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

function buildPathForRoute(
  nextRoute: AppRoute,
  options?: {
    projectId?: string;
    scrollToSection?: string;
    redirect?: string | null;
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
    case "login":
      return options?.redirect
        ? `/login?redirect=${encodeURIComponent(options.redirect)}`
        : "/login";
    case "signup":
      return options?.redirect
        ? `/signup?redirect=${encodeURIComponent(options.redirect)}`
        : "/signup";
    case "explore":
      return "/explore";
    case "projects":
      return `/projects${buildProjectsSearchString(options?.filters ?? {})}`;
    case "project-details":
      return `/projects/${encodeURIComponent(options?.projectId ?? "campusassist-ai")}`;
    case "contact":
      return "/#contact";
    case "dashboard":
      return "/home";
    case "upload":
      return options?.projectId
        ? `/upload?edit=${encodeURIComponent(options.projectId)}`
        : "/upload";
    case "guidance-request":
      return "/upload?mode=guidance";
    case "notifications":
      return "/notifications";
    case "profile":
      return "/profile";
    case "my-projects":
      return "/profile/projects";
    case "guidance-requests":
      return "/profile/guidance";
    case "following":
      return "/profile/network?tab=following";
    case "followers":
      return "/profile/network?tab=followers";
    case "edit-profile":
      return "/profile/settings";
    case "change-password":
      return "/profile/settings?section=password";
    default:
      return "/";
  }
}

function readInitialAuth(): boolean {
  try {
    return window.sessionStorage.getItem(AUTH_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(readInitialAuth);
  const [route, setRoute] = useState<AppRoute>("landing");
  const [prevRoute, setPrevRoute] = useState<AppRoute>("landing");
  const [activeAnchor, setActiveAnchor] = useState<string | null>(null);
  const [redirectTarget, setRedirectTarget] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile>(INITIAL_USER_PROFILE);
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("campusassist-ai");
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [guidanceRequests, setGuidanceRequests] =
    useState<GuidanceRequest[]>(INITIAL_GUIDANCE_REQUESTS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [peers, setPeers] = useState<PeerConnection[]>(INITIAL_PEERS);
  const [comments, setComments] = useState<ProjectComment[]>(() => loadAllPrototypeComments());
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

  useEffect(() => {
    persistPrototypeComments(comments);
  }, [comments]);

  // Directory URL-synced filter state
  const [dirFilterDepts, setDirFilterDepts] = useState<DepartmentCode[]>([]);
  const [dirFilterCats, setDirFilterCats] = useState<ProjectCategory[]>([]);
  const [dirSearch, setDirSearch] = useState<string>("");
  const [dirSort, setDirSort] = useState<"views" | "likes" | "score">("views");
  const [dirSyncKey, setDirSyncKey] = useState<number>(0);

  // Unauthenticated Project Gate Modal
  const [authModalState, setAuthModalState] = useState<{
    isOpen: boolean;
    projectTitle?: string;
    targetPath: string;
  }>({
    isOpen: false,
    projectTitle: undefined,
    targetPath: "/projects/campusassist-ai",
  });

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
    (
      pathname: string,
      search: string,
      hash: string,
      authed: boolean,
      currentProjects: Project[],
    ) => {
      const parsed = parseBrowserLocation(pathname, search, hash);

      // Authenticated students accessing /explore redirect cleanly to /projects preserving query params
      if (parsed.route === "explore" && authed) {
        const nextUrl = `/projects${search}`;
        window.history.replaceState(null, "", nextUrl);
        const filters = parsed.filters ?? parseProjectFiltersFromSearch(search);
        setDirFilterDepts(filters.departments);
        setDirFilterCats(filters.categories);
        setDirSearch(filters.query);
        setDirSort(filters.sort);
        setDirSyncKey((k) => k + 1);
        setActiveAnchor(null);
        setRoute("projects");
        return;
      }

      // Direct unauthenticated access to /projects/[id] must never expose protected project details
      if (parsed.route === "project-details" && !authed) {
        const requestedId = parsed.projectId ?? "campusassist-ai";
        const matched = currentProjects.find((p) => p.id === requestedId);
        const targetPath = `/projects/${encodeURIComponent(requestedId)}`;
        setRoute("projects");
        setActiveAnchor(null);
        setAuthModalState({
          isOpen: true,
          projectTitle: matched?.title,
          targetPath,
        });
        return;
      }

      // Unauthenticated user attempting protected student routes
      if (PROTECTED_ROUTES.includes(parsed.route) && !authed) {
        const intended = `${pathname}${search}`;
        const loginUrl = `/login?redirect=${encodeURIComponent(intended)}`;
        window.history.replaceState(null, "", loginUrl);
        setRedirectTarget(intended);
        setRoute("login");
        setActiveAnchor(null);
        return;
      }

      // Authenticated user visiting /login or /signup goes to dashboard home
      if ((parsed.route === "login" || parsed.route === "signup") && authed) {
        window.history.replaceState(null, "", "/home");
        setRoute("dashboard");
        setActiveAnchor(null);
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

      if (parsed.route === "upload" && parsed.projectId) {
        const found = currentProjects.find((p) => p.id === parsed.projectId) ?? null;
        setEditingProject(found);
      } else if (parsed.route === "upload") {
        setEditingProject(null);
      }

      if (parsed.route === "login" || parsed.route === "signup") {
        setRedirectTarget(parsed.redirectTarget ?? null);
      }

      setRoute(parsed.route);
      setActiveAnchor(parsed.scrollToSection ?? null);

      if (parsed.scrollToSection) {
        scrollToElement(parsed.scrollToSection);
      }
    },
    [scrollToElement],
  );

  // Hydrate route from browser URL on load & handle back/forward navigation
  useEffect(() => {
    applyLocationToState(
      window.location.pathname,
      window.location.search,
      window.location.hash,
      isAuthenticated,
      projects,
    );

    const handlePopState = () => {
      applyLocationToState(
        window.location.pathname,
        window.location.search,
        window.location.hash,
        isAuthenticated,
        projects,
      );
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
    // Only run popstate binding when auth state changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: {
        projectId?: string;
        commentId?: string;
        authMode?: "signin" | "signup";
        filterDept?: DepartmentCode | null;
        filterCat?: ProjectCategory | null;
        searchQuery?: string;
        scrollToSection?: string;
        redirect?: string | null;
      },
    ) => {
      const normalizedRoute: AppRoute = nextRoute === "contact" ? "landing" : nextRoute;
      const effectiveScrollSection = nextRoute === "contact" ? "contact" : options?.scrollToSection;

      // Authenticated students never visit /explore — redirect to /projects
      if (normalizedRoute === "explore" && isAuthenticated) {
        const nextPath = "/projects";
        window.history.pushState(null, "", nextPath);
        setPrevRoute(route);
        setRoute("projects");
        setActiveAnchor(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      // Unauthenticated visitor trying to open a complete project page
      if (normalizedRoute === "project-details" && !isAuthenticated) {
        const targetId = options?.projectId ?? selectedProjectId;
        const matched = projects.find((p) => p.id === targetId);
        setAuthModalState({
          isOpen: true,
          projectTitle: matched?.title,
          targetPath: `/projects/${encodeURIComponent(targetId)}`,
        });
        return;
      }

      // Protected student space guard
      if (PROTECTED_ROUTES.includes(normalizedRoute) && !isAuthenticated) {
        const intended = buildPathForRoute(normalizedRoute, {
          projectId: options?.projectId,
        });
        const loginUrl = buildPathForRoute("login", { redirect: intended });
        window.history.pushState(null, "", loginUrl);
        setRedirectTarget(intended);
        setPrevRoute(route);
        setRoute("login");
        setActiveAnchor(null);
        addToast(
          "Student Login Required",
          "Please sign in with your college email to access this page.",
          "info",
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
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
        if (normalizedRoute === "upload") {
          const found = projects.find((p) => p.id === options.projectId) ?? null;
          setEditingProject(found);
        } else {
          setSelectedProjectId(options.projectId);
        }
      } else if (normalizedRoute === "upload") {
        setEditingProject(null);
      }

      const effectiveRedirect =
        options?.redirect !== undefined
          ? options.redirect
          : normalizedRoute === "login" || normalizedRoute === "signup"
            ? redirectTarget
            : null;

      if (normalizedRoute === "login" || normalizedRoute === "signup") {
        setRedirectTarget(effectiveRedirect);
      }

      const nextUrl = buildPathForRoute(normalizedRoute, {
        projectId: options?.projectId,
        scrollToSection: effectiveScrollSection,
        redirect: effectiveRedirect,
        filters: dirFiltersPayload,
      });

      window.history.pushState(null, "", nextUrl);
      setPrevRoute(route);
      setRoute(normalizedRoute);
      setActiveAnchor(effectiveScrollSection ?? null);

      if (normalizedRoute === "project-details") {
        setHighlightedCommentId(options?.commentId ?? null);
      } else {
        setHighlightedCommentId(null);
      }

      if (effectiveScrollSection) {
        scrollToElement(effectiveScrollSection);
      } else if (!options?.commentId) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [
      isAuthenticated,
      route,
      projects,
      selectedProjectId,
      redirectTarget,
      addToast,
      scrollToElement,
    ],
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

  // Handle clicking any project card/CTA — gates unauthenticated visitors with AuthRequiredModal
  const handleOpenProject = useCallback(
    (project: Project) => {
      if (!isAuthenticated) {
        setAuthModalState({
          isOpen: true,
          projectTitle: project.title,
          targetPath: `/projects/${encodeURIComponent(project.id)}`,
        });
        return;
      }
      navigate("project-details", { projectId: project.id });
    },
    [isAuthenticated, navigate],
  );

  const completeAuthRedirect = useCallback(
    (toastTitle: string, toastDesc: string) => {
      try {
        window.sessionStorage.setItem(AUTH_STORAGE_KEY, "true");
      } catch {
        // ignore storage errors
      }
      setIsAuthenticated(true);
      setAuthModalState((prev) => ({ ...prev, isOpen: false }));

      const destination = redirectTarget;
      setRedirectTarget(null);

      if (destination && destination.startsWith("/")) {
        const urlObj = new URL(destination, window.location.origin);
        window.history.pushState(null, "", destination);
        applyLocationToState(urlObj.pathname, urlObj.search, urlObj.hash, true, projects);
      } else {
        window.history.pushState(null, "", "/home");
        setRoute("dashboard");
        setActiveAnchor(null);
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
      addToast(toastTitle, toastDesc);
    },
    [redirectTarget, applyLocationToState, projects, addToast],
  );

  const handleAuthenticate = (payload: {
    mode: "login" | "signup";
    name?: string;
    email: string;
    department?: DepartmentCode;
    rollNo?: string;
    year?: string;
  }) => {
    if (payload.mode === "signup" && payload.name) {
      setUser((prev) => ({
        ...prev,
        name: payload.name!,
        email: payload.email,
        department: payload.department ?? prev.department,
        rollNo: payload.rollNo ?? prev.rollNo,
        year: payload.year ?? prev.year,
        username: payload.name!.toLowerCase().replace(/[^a-z0-9]/g, "_"),
      }));
    }
    completeAuthRedirect(
      payload.mode === "signup" ? "Welcome to Build-X!" : "Signed In Successfully",
      `Logged in as ${payload.name ?? user.name}.`,
    );
  };

  const handleQuickDemoLogin = () => {
    setUser(INITIAL_USER_PROFILE);
    completeAuthRedirect(
      "College Email Session Active",
      "Signed in as K. Nikhil (CSE · 22B81A6601).",
    );
  };

  const handleLogout = () => {
    try {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setIsAuthenticated(false);
    setRedirectTarget(null);
    window.history.pushState(null, "", "/");
    setRoute("landing");
    setActiveAnchor(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    addToast("Signed Out", "You have safely exited your student session.", "info");
  };

  const handleToggleBookmark = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = !p.isBookmarked;
        addToast(
          next ? "Project Bookmarked" : "Removed Bookmark",
          p.title,
          next ? "success" : "info",
        );
        return { ...p, isBookmarked: next };
      }),
    );
  };

  const handleToggleFollowProject = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const next = !p.isFollowed;
        addToast(
          next ? "Following Project Updates" : "Unfollowed Project",
          p.title,
          next ? "success" : "info",
        );
        return {
          ...p,
          isFollowed: next,
          followersCount: p.followersCount + (next ? 1 : -1),
        };
      }),
    );
  };

  const handleToggleLikeProject = (projectId: string) => {
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, likes: p.likes + 1 } : p)));
    addToast("Appreciated Project", "Added +1 appreciation to this build.");
  };

  const handleToggleFollowMember = (projectId: string, memberId: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        return {
          ...p,
          teamMembers: p.teamMembers.map((m) => {
            if (m.id !== memberId) return m;
            const next = !m.isFollowing;
            addToast(next ? `Following ${m.name}` : `Unfollowed ${m.name}`);
            return { ...m, isFollowing: next };
          }),
        };
      }),
    );
  };

  const handleSubmitProject = (submitted: Project, isDraft: boolean) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === submitted.id);
      if (exists) {
        return prev.map((p) => (p.id === submitted.id ? submitted : p));
      }
      return [submitted, ...prev];
    });
    setEditingProject(null);
    if (isDraft) {
      addToast("Draft Saved", `${submitted.title} saved to My Projects.`);
      navigate("my-projects");
    } else {
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          category: "Verification",
          title: `${submitted.title} Entered Verification Queue`,
          description: `Submitted to Build-X Admin Review Panel (${submitted.department}).`,
          timeAgo: "Just now",
          group: "Today",
          unread: true,
          actionLabel: "View My Projects",
          targetRoute: "my-projects",
        },
        ...prev,
      ]);
      addToast(
        "Submitted for Admin Verification",
        `${submitted.title} queued for Build-X admin review.`,
      );
      navigate("my-projects");
    }
  };

  const handleDeleteProject = (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    addToast("Project Removed", target ? target.title : undefined, "info");
  };

  const handleSubmitGuidance = (ticket: GuidanceRequest) => {
    setGuidanceRequests((prev) => [ticket, ...prev]);
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        category: "Guidance",
        title: `Guidance Ticket ${ticket.ticketCode} Created`,
        description: `Routed to Build-X ${ticket.department} Admin Guidance Desk.`,
        timeAgo: "Just now",
        group: "Today",
        unread: true,
        actionLabel: "Open Ticket",
        targetRoute: "guidance-requests",
      },
      ...prev,
    ]);
    addToast("Guidance Request Sent", `Ticket ${ticket.ticketCode} created.`);
    navigate("guidance-requests");
  };

  const handleResolveGuidance = (id: string, note?: string) => {
    setGuidanceRequests((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              status: "Resolved",
              adminReply: note?.trim()
                ? `${r.adminReply ? r.adminReply + " | " : ""}Student update: ${note.trim()}`
                : r.adminReply,
            }
          : r,
      ),
    );
    addToast("Ticket Marked Resolved", "Guidance thread archived as resolved.");
  };

  const handleToggleFollowPeer = (peerId: string) => {
    setPeers((prev) => {
      const updated = prev.map((peer) => {
        if (peer.id !== peerId) return peer;
        const next = !peer.isFollowing;
        addToast(next ? `Following ${peer.name}` : `Unfollowed ${peer.name}`);
        return {
          ...peer,
          isFollowing: next,
          followersCount: peer.followersCount + (next ? 1 : -1),
        };
      });
      const newFollowingCount = updated.filter((p) => p.isFollowing).length;
      setUser((u) => ({ ...u, followingCount: newFollowingCount }));
      return updated;
    });
  };

  const pushDiscussionNotification = useCallback(
    (payload: {
      dedupeKey: string;
      title: string;
      description: string;
      actionLabel: string;
      projectId: string;
      commentId: string;
    }) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === payload.dedupeKey)) {
          return prev;
        }
        return [
          {
            id: payload.dedupeKey,
            category: "Discussion",
            title: payload.title,
            description: payload.description,
            timeAgo: "Just now",
            group: "Today",
            unread: true,
            actionLabel: payload.actionLabel,
            targetRoute: "project-details",
            targetProjectId: payload.projectId,
            targetCommentId: payload.commentId,
          },
          ...prev,
        ];
      });
    },
    [],
  );

  const handlePostComment = (params: {
    projectId: string;
    text: string;
    parentCommentId?: string | null;
    replyToCommentId?: string | null;
    replyToIdentity?: string | null;
  }) => {
    if (!isAuthenticated) {
      return { ok: false, error: "Please sign in to participate in project discussions." };
    }

    const project = projects.find((p) => p.id === params.projectId);
    if (!project) {
      return { ok: false, error: "Project not found." };
    }

    const newComment = buildNewCommentRecord({
      projectId: params.projectId,
      user,
      text: params.text,
      parentCommentId: params.parentCommentId ?? null,
      replyToCommentId: params.replyToCommentId ?? null,
      replyToIdentity: params.replyToIdentity ?? null,
    });

    setComments((prev) => [...prev, newComment]);

    const actorIdentity = formatStudentCommentIdentity(user.name, user.rollNo);
    const actorRoleBadge = getProjectRoleBadge(project, user.name, user.rollNo);

    if (params.parentCommentId) {
      const targetParent = comments.find(
        (c) => c.id === (params.replyToCommentId ?? params.parentCommentId),
      );
      // Skip self-reply notifications
      if (targetParent && targetParent.authorStudentId !== user.id) {
        const isCreatorReply = actorRoleBadge === "Project Creator";
        pushDiscussionNotification({
          dedupeKey: `notif-disc-reply-${newComment.id}`,
          title: isCreatorReply
            ? `Project Creator replied on ${project.title}`
            : `${actorIdentity} replied in ${project.title}`,
          description: `"${params.text.slice(0, 96)}${params.text.length > 96 ? "..." : ""}"`,
          actionLabel: "View Reply",
          projectId: project.id,
          commentId: newComment.id,
        });
      }
      addToast("Reply Posted", `Your reply was added to ${project.title}.`);
    } else {
      // Skip self-comment notification if current user is the project creator
      if (actorRoleBadge !== "Project Creator") {
        pushDiscussionNotification({
          dedupeKey: `notif-disc-cmt-${newComment.id}`,
          title: `New discussion comment on ${project.title}`,
          description: `${actorIdentity}: "${params.text.slice(0, 88)}${params.text.length > 88 ? "..." : ""}"`,
          actionLabel: "Open Discussion",
          projectId: project.id,
          commentId: newComment.id,
        });
      }
      addToast("Comment Posted", `Published under ${actorIdentity}.`);
    }

    return { ok: true };
  };

  const handleToggleCommentLike = (commentId: string) => {
    if (!isAuthenticated) return;
    const { updated, liked, target } = applyToggleLike(comments, commentId, user.id);
    setComments(updated);

    // Emit a deduplicated notification only when liking another student's comment
    if (liked && target && target.authorStudentId !== user.id) {
      const project = projects.find((p) => p.id === target.projectId);
      const actorIdentity = formatStudentCommentIdentity(user.name, user.rollNo);
      if (project) {
        pushDiscussionNotification({
          dedupeKey: `notif-disc-like-${target.id}-${user.id}`,
          title: `${actorIdentity} liked a comment on ${project.title}`,
          description: `"${target.text.slice(0, 90)}${target.text.length > 90 ? "..." : ""}"`,
          actionLabel: "View Comment",
          projectId: project.id,
          commentId: target.id,
        });
      }
    }
  };

  const handleEditComment = (commentId: string, newText: string) => {
    const target = comments.find((c) => c.id === commentId);
    if (!target || target.authorStudentId !== user.id) {
      return { ok: false, error: "You can only edit your own comments." };
    }
    setComments((prev) => applyEditComment(prev, commentId, user.id, newText));
    addToast("Comment Updated", "Your edited text has been saved.");
    return { ok: true };
  };

  const handleDeleteComment = (commentId: string) => {
    setComments((prev) => applyDeleteComment(prev, commentId, user.id));
    addToast("Comment Deleted", "Your comment was removed from the discussion.", "info");
  };

  const handleReportComment = (
    commentId: string,
    reason: CommentReportReason,
    details?: string,
  ) => {
    setComments((prev) => applyReportComment(prev, commentId, user.id, reason, details));
    addToast(
      "Comment Reported",
      `Flagged (${reason}) for Build-X administrator moderation.`,
      "info",
    );
  };

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0];

  const isAuthPage = route === "login" || route === "signup";

  const renderPage = () => {
    if (isAuthPage) {
      return (
        <AuthSuitePage
          mode={route === "signup" ? "signup" : "login"}
          redirectTarget={redirectTarget}
          onAuthenticate={handleAuthenticate}
          onQuickDemoLogin={handleQuickDemoLogin}
          onSwitchMode={(nextMode) => navigate(nextMode, { redirect: redirectTarget })}
          onNavigate={navigate}
        />
      );
    }

    if (route === "landing") {
      return (
        <LandingPage
          projects={projects}
          isAuthenticated={isAuthenticated}
          onNavigate={navigate}
          onOpenProject={handleOpenProject}
          onToast={(t, d) => addToast(t, d)}
        />
      );
    }

    if (route === "dashboard") {
      return (
        <DashboardHomePage
          user={user}
          projects={projects}
          onNavigate={navigate}
          onToggleBookmark={handleToggleBookmark}
        />
      );
    }

    if (route === "projects") {
      return (
        <ProjectsDirectoryPage
          key={`dir-${dirSyncKey}`}
          projects={projects}
          isAuthenticated={isAuthenticated}
          initialDepartments={dirFilterDepts}
          initialCategories={dirFilterCats}
          initialSearch={dirSearch}
          initialSort={dirSort}
          onSyncUrlFilters={handleSyncDirectoryUrl}
          onNavigate={navigate}
          onOpenProject={handleOpenProject}
          onToggleBookmark={handleToggleBookmark}
        />
      );
    }

    if (route === "project-details" && isAuthenticated) {
      return (
        <ProjectDetailsPage
          project={activeProject}
          currentUser={user}
          projectComments={comments}
          highlightedCommentId={highlightedCommentId}
          onBack={() =>
            navigate(
              prevRoute === "project-details" || prevRoute === "explore" ? "projects" : prevRoute,
            )
          }
          onNavigate={navigate}
          onToggleBookmark={handleToggleBookmark}
          onToggleFollowProject={handleToggleFollowProject}
          onToggleLikeProject={handleToggleLikeProject}
          onToggleFollowMember={handleToggleFollowMember}
          onPostComment={handlePostComment}
          onToggleCommentLike={handleToggleCommentLike}
          onEditComment={handleEditComment}
          onDeleteComment={handleDeleteComment}
          onReportComment={handleReportComment}
          onClearHighlightedComment={() => setHighlightedCommentId(null)}
          onToast={(t, d) => addToast(t, d)}
        />
      );
    }

    if (route === "upload" || route === "guidance-request") {
      return (
        <UploadAndGuidancePage
          mode={route === "guidance-request" ? "guidance" : "complete"}
          user={user}
          editingProject={editingProject}
          onSwitchMode={(m) => navigate(m === "guidance" ? "guidance-request" : "upload")}
          onSubmitProject={handleSubmitProject}
          onSubmitGuidance={handleSubmitGuidance}
          onNavigate={navigate}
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

    if (route === "notifications") {
      return (
        <NotificationsHubPage
          user={user}
          notifications={notifications}
          onMarkAllRead={() => {
            setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
            addToast("All Alerts Marked Read");
          }}
          onToggleRead={(id) =>
            setNotifications((prev) =>
              prev.map((n) => (n.id === id ? { ...n, unread: !n.unread } : n)),
            )
          }
          onNavigate={navigate}
          onToast={(t, d) => addToast(t, d)}
        />
      );
    }

    if (STUDENT_SPACE_ROUTES.includes(route)) {
      return (
        <StudentSpaceLayout
          currentRoute={route}
          user={user}
          onNavigate={(r) => navigate(r)}
          onLogout={handleLogout}
        >
          {route === "profile" && (
            <StudentProfilePage
              user={user}
              projects={projects}
              guidanceRequests={guidanceRequests}
              onNavigate={navigate}
              onToast={(t, d) => addToast(t, d)}
            />
          )}
          {route === "my-projects" && (
            <MyProjectsPage
              user={user}
              projects={projects}
              onNavigate={navigate}
              onEditProject={(proj) => {
                setEditingProject(proj);
                navigate("upload", { projectId: proj.id });
              }}
              onDeleteProject={handleDeleteProject}
            />
          )}
          {route === "guidance-requests" && (
            <GuidanceRequestsPage
              requests={guidanceRequests}
              onNavigate={navigate}
              onResolveRequest={handleResolveGuidance}
            />
          )}
          {(route === "following" || route === "followers") && (
            <ConnectionsPage
              mode={route}
              peers={peers}
              onSwitchMode={(m) => navigate(m)}
              onToggleFollowPeer={handleToggleFollowPeer}
              onNavigate={navigate}
            />
          )}
          {(route === "edit-profile" || route === "change-password") && (
            <EditProfilePage
              user={user}
              focusSection={route === "change-password" ? "password" : "profile"}
              onSaveProfile={(updated) => {
                setUser(updated);
                addToast("Profile Saved", "Your student portfolio settings were updated.");
              }}
              onChangePassword={() =>
                addToast("Password Updated", "Your Build-X account password has been changed.")
              }
              onToast={(t, d) => addToast(t, d)}
            />
          )}
        </StudentSpaceLayout>
      );
    }

    return null;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F7FC]">
      {isAuthenticated ? (
        <DashboardHeader
          currentRoute={route}
          activeAnchor={activeAnchor}
          user={user}
          notifications={notifications}
          onNavigate={navigate}
          onMarkAllNotificationsRead={() => {
            setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
            addToast("Notifications Cleared", "All campus alerts marked as read.");
          }}
          onMarkNotificationRead={(id) =>
            setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)))
          }
          onLogout={handleLogout}
        />
      ) : (
        <PublicHeader currentRoute={route} activeAnchor={activeAnchor} onNavigate={navigate} />
      )}

      <main className="flex-1">{renderPage()}</main>

      {!isAuthPage && (
        <DarkFooter
          isAuthenticated={isAuthenticated}
          onNavigate={navigate}
          onToast={(t, d) => addToast(t, d, "info")}
        />
      )}

      <AuthRequiredModal
        isOpen={authModalState.isOpen}
        projectTitle={authModalState.projectTitle}
        onClose={() => {
          setAuthModalState((prev) => ({ ...prev, isOpen: false }));
          if (window.location.pathname.startsWith("/projects/") && !isAuthenticated) {
            window.history.replaceState(null, "", "/projects");
          }
        }}
        onSignUp={() => {
          const target = authModalState.targetPath;
          setAuthModalState((prev) => ({ ...prev, isOpen: false }));
          navigate("signup", { redirect: target });
        }}
        onLogin={() => {
          const target = authModalState.targetPath;
          setAuthModalState((prev) => ({ ...prev, isOpen: false }));
          navigate("login", { redirect: target });
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
