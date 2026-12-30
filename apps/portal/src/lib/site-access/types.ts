/** Public state of the student portal, set by staff in the admin console. */
export type SiteAccess = {
  portalOpen: boolean;
  signupsOpen: boolean;
  /** False when new students can only join with Google. */
  emailSignupsOpen: boolean;
  uploadsOpen: boolean;
  applicationsOpen: boolean;
  opensAt: string | null;
  title: string;
  message: string;
  buttonLabel: string;
  buttonUrl: string;
  contactEmail: string;
  showJoinLink: boolean;
  /** True when this visitor holds the staff preview link. */
  preview: boolean;
};

export const OPEN_ACCESS: SiteAccess = {
  portalOpen: true,
  signupsOpen: true,
  emailSignupsOpen: true,
  uploadsOpen: true,
  applicationsOpen: true,
  opensAt: null,
  title: "",
  message: "",
  buttonLabel: "",
  buttonUrl: "",
  contactEmail: "",
  showJoinLink: true,
  preview: false,
};

export const PREVIEW_COOKIE = "buildx-preview";
export const SIGNUPS_CLOSED_MESSAGE =
  "New sign-ups are closed right now. Existing members can still sign in.";
export const EMAIL_SIGNUPS_CLOSED_MESSAGE =
  "Please use Continue with Google to create your account.";
export const UPLOADS_CLOSED_MESSAGE =
  "Project submissions are paused right now. Your existing projects are safe.";

export type AccessDecision =
  | { kind: "allow" }
  | { kind: "redirect"; to: string }
  | { kind: "refuse"; message: string; closed: boolean };

const matches = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

/** Pages and endpoints that work whatever the switches say. */
export function isAlwaysAvailable(pathname: string): boolean {
  return [
    "/join",
    "/api/join",
    "/api/assistant",
    "/api/launch",
    "/api/site-access",
    "/api/storage/r2",
    "/api/auth/logout",
  ].some((base) => matches(pathname, base));
}

/** Where visitors go while the portal is closed: the registration form, if it is taking answers. */
export function closedDestination(pathname: string, access: SiteAccess): string {
  if (!access.applicationsOpen) return "/closed";
  return pathname === "/signup" ? "/join?from=signup" : "/join?from=login";
}

export function decideAccess(pathname: string, access: SiteAccess): AccessDecision {
  if (isAlwaysAvailable(pathname)) return { kind: "allow" };
  const isApi = matches(pathname, "/api");
  const open = access.portalOpen || access.preview;

  if (pathname === "/closed") return open ? { kind: "redirect", to: "/" } : { kind: "allow" };
  if (!open) {
    return isApi
      ? {
          kind: "refuse",
          closed: true,
          message: access.title || "The student portal is closed right now.",
        }
      : { kind: "redirect", to: closedDestination(pathname, access) };
  }
  if (!access.signupsOpen) {
    if (pathname === "/signup") return { kind: "redirect", to: "/login?error=signups_closed" };
    if (pathname === "/api/auth/signup") {
      return { kind: "refuse", closed: false, message: SIGNUPS_CLOSED_MESSAGE };
    }
  }
  if (!access.emailSignupsOpen && pathname === "/api/auth/signup") {
    return { kind: "refuse", closed: false, message: EMAIL_SIGNUPS_CLOSED_MESSAGE };
  }
  return { kind: "allow" };
}
