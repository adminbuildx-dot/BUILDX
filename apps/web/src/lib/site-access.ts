import { useSyncExternalStore } from "react";
import { publicSupabase } from "./supabase";

export type SiteAccess = {
  portalOpen: boolean;
  applicationsOpen: boolean;
  /** True once the portal opened while this visitor was on the site. */
  justOpened: boolean;
};

const CACHE_KEY = "buildx-access";
const CHECK_EVERY_MS = 12_000;
// Until the answer arrives, offer nothing that might be closed.
let current: SiteAccess = { portalOpen: false, applicationsOpen: false, justOpened: false };
let answered = false;
let timer: number | undefined;
const listeners = new Set<() => void>();

try {
  const raw = sessionStorage.getItem(CACHE_KEY);
  if (raw) current = { ...current, ...(JSON.parse(raw) as Partial<SiteAccess>), justOpened: false };
} catch {
  // Private browsing: start from nothing.
}

async function check() {
  const { data } = (await publicSupabase?.rpc("buildx_site_access")) ?? { data: null };
  if (!data) return;
  const portalOpen = data.portalOpen === true;
  const applicationsOpen = data.applicationsOpen === true;
  const justOpened = current.justOpened || (answered && portalOpen && !current.portalOpen);
  answered = true;
  if (
    portalOpen === current.portalOpen &&
    applicationsOpen === current.applicationsOpen &&
    justOpened === current.justOpened
  ) {
    return;
  }
  current = { portalOpen, applicationsOpen, justOpened };
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ portalOpen, applicationsOpen }));
  } catch {
    // Not important.
  }
  listeners.forEach((notify) => notify());
}

/** While the portal is closed, looks again every few seconds so launch reaches open pages. */
function schedule() {
  window.clearTimeout(timer);
  timer = window.setTimeout(
    async () => {
      if (!document.hidden) await check().catch(() => undefined);
      if (listeners.size > 0 && !current.portalOpen) schedule();
    },
    // Spread out, so many open pages do not all ask in the same second.
    CHECK_EVERY_MS + Math.random() * 4_000,
  );
}

function subscribe(notify: () => void) {
  if (listeners.size === 0) {
    void check().catch(() => undefined);
    schedule();
  }
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) window.clearTimeout(timer);
  };
}

/** What staff have switched on in Launch Controls. */
export const useSiteAccess = (): SiteAccess => useSyncExternalStore(subscribe, () => current);
