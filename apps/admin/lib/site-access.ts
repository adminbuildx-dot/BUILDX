export const SITE_ACCESS_KEY = "site_access";

export interface SiteAccessSettings {
  portalOpen: boolean;
  signupsOpen: boolean;
  /** Off means new students can only join with Google. */
  emailSignupsOpen: boolean;
  uploadsOpen: boolean;
  applicationsOpen: boolean;
  /** Open the portal by itself once `opensAt` has passed. */
  autoOpen: boolean;
  opensAt: string;
  title: string;
  message: string;
  buttonLabel: string;
  buttonUrl: string;
  contactEmail: string;
  showJoinLink: boolean;
  previewKey: string;
}

export const DEFAULT_SITE_ACCESS: SiteAccessSettings = {
  portalOpen: true,
  signupsOpen: true,
  emailSignupsOpen: true,
  uploadsOpen: true,
  applicationsOpen: true,
  autoOpen: false,
  opensAt: "",
  title: "",
  message: "",
  buttonLabel: "",
  buttonUrl: "",
  contactEmail: "",
  showJoinLink: true,
  previewKey: "",
};

export const HOLDING_PAGE_TEMPLATES = [
  {
    id: "launch",
    label: "Launching soon",
    title: "The student portal opens soon",
    message:
      "Share your projects, find teammates and get guidance from staff, all in one place.\nWe are finishing the last checks before opening to every SVCE student.",
  },
  {
    id: "maintenance",
    label: "Maintenance",
    title: "We will be right back",
    message: "The student portal is being improved.\nYour projects and account are safe.",
  },
  {
    id: "busy",
    label: "High traffic",
    title: "It is very busy right now",
    message:
      "More students than usual are using the portal, so we have paused access for a short time.\nPlease try again in a few minutes.",
  },
] as const;

const text = (value: unknown, max: number) =>
  String(value ?? "")
    .trim()
    .slice(0, max);

export function readSiteAccess(raw: unknown): SiteAccessSettings {
  return {
    ...DEFAULT_SITE_ACCESS,
    ...(raw && typeof raw === "object" ? (raw as Partial<SiteAccessSettings>) : {}),
  };
}

/** Checks what staff typed. `previewKey` is never taken from the browser. */
export function validateSiteAccess(
  raw: Record<string, unknown>,
  previewKey: string,
): { settings: SiteAccessSettings; errors: Record<string, string> } {
  const settings: SiteAccessSettings = {
    portalOpen: raw.portalOpen === true,
    signupsOpen: raw.signupsOpen === true,
    // Older saved settings do not have this switch, so only an explicit "off" turns it off.
    emailSignupsOpen: raw.emailSignupsOpen !== false,
    uploadsOpen: raw.uploadsOpen === true,
    applicationsOpen: raw.applicationsOpen === true,
    autoOpen: raw.autoOpen === true,
    opensAt: text(raw.opensAt, 40),
    title: text(raw.title, 90),
    message: text(raw.message, 600),
    buttonLabel: text(raw.buttonLabel, 40),
    buttonUrl: text(raw.buttonUrl, 300),
    contactEmail: text(raw.contactEmail, 160),
    showJoinLink: raw.showJoinLink === true,
    previewKey,
  };
  const errors: Record<string, string> = {};
  if (settings.opensAt) {
    const date = new Date(settings.opensAt);
    if (Number.isNaN(date.getTime())) errors.opensAt = "Enter a valid date and time.";
    else settings.opensAt = date.toISOString();
  }
  if (settings.autoOpen && !settings.opensAt) {
    errors.opensAt = "Choose the date and time to open automatically.";
  }
  if (settings.buttonUrl && !/^https:\/\/[^\s]+$/.test(settings.buttonUrl)) {
    errors.buttonUrl = "Enter a full link starting with https://";
  }
  if (Boolean(settings.buttonUrl) !== Boolean(settings.buttonLabel)) {
    errors[settings.buttonUrl ? "buttonLabel" : "buttonUrl"] =
      "The extra button needs both a label and a link.";
  }
  if (settings.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.contactEmail)) {
    errors.contactEmail = "Enter a valid email address.";
  }
  return { settings, errors };
}

/** True when students can get in now, counting an opening time that has already passed. */
export function isPortalOpen(settings: SiteAccessSettings, now = new Date()): boolean {
  return (
    settings.portalOpen ||
    (settings.autoOpen && Boolean(settings.opensAt) && new Date(settings.opensAt) <= now)
  );
}
