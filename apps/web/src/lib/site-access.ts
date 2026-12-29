import { useEffect, useState } from "react";
import { publicSupabase } from "./supabase";

export type SiteAccess = { portalOpen: boolean; applicationsOpen: boolean };

const CACHE_KEY = "buildx-access";
// Until the answer arrives, offer nothing that might be closed.
const UNKNOWN: SiteAccess = { portalOpen: false, applicationsOpen: false };

function cached(): SiteAccess {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as SiteAccess) : UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}

/** What staff have switched on in Launch Controls. Sign-in links appear only while the portal is open. */
export function useSiteAccess(): SiteAccess {
  const [access, setAccess] = useState<SiteAccess>(cached);
  useEffect(() => {
    let active = true;
    void publicSupabase?.rpc("buildx_site_access").then(({ data }) => {
      if (!active || !data) return;
      const next = {
        portalOpen: data.portalOpen === true,
        applicationsOpen: data.applicationsOpen === true,
      };
      setAccess(next);
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {
        // Private browsing: ask again next time.
      }
    });
    return () => {
      active = false;
    };
  }, []);
  return access;
}
