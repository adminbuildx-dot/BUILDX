import { useEffect, useState } from "react";
import { publicSupabase } from "./supabase";

export type OpenRole = { code: string; title: string; summary: string };

let known: OpenRole[] = [];

/** Roles staff have opened under Team Applications in the admin console. */
export function useOpenRoles(): OpenRole[] {
  const [roles, setRoles] = useState<OpenRole[]>(known);
  useEffect(() => {
    let active = true;
    void publicSupabase?.rpc("buildx_open_roles").then(({ data }) => {
      if (!Array.isArray(data)) return;
      known = data as OpenRole[];
      if (active) setRoles(known);
    });
    return () => {
      active = false;
    };
  }, []);
  return roles;
}
