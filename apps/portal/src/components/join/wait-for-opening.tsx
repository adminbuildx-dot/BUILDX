"use client";

import { useEffect } from "react";

/** Moves people waiting on the holding page into the portal soon after staff open it. */
export function WaitForOpening() {
  useEffect(() => {
    let timer: number;
    const next = () => {
      // Spread out, so a full hall does not ask in the same second.
      timer = window.setTimeout(check, 9_000 + Math.random() * 5_000);
    };
    const check = async () => {
      try {
        const response = await fetch("/api/site-access", { cache: "no-store" });
        const access = (await response.json()) as { portalOpen?: boolean };
        if (access.portalOpen) {
          window.location.replace("/");
          return;
        }
      } catch {
        // Offline for a moment: keep waiting.
      }
      next();
    };
    next();
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
