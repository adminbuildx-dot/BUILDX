import { useEffect, useState } from "react";
import { publicSupabase } from "./supabase";

export type OpenRole = { code: string; title: string; summary: string };

/** Roles staff have opened under Team Applications in the admin console. */
export function useOpenRoles(): OpenRole[] {
  const [roles, setRoles] = useState<OpenRole[]>([]);
  useEffect(() => {
    let active = true;
    void publicSupabase?.rpc("buildx_open_roles").then(({ data }) => {
      if (active && Array.isArray(data)) setRoles(data as OpenRole[]);
    });
    return () => {
      active = false;
    };
  }, []);
  return roles;
}
