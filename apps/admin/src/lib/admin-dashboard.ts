import { createClient } from "@buildx/db/server";
import type { Json } from "@buildx/db/types";

export type AdminDashboardStats = {
  students: number;
  projects: number;
  pendingReview: number;
  published: number;
  slaBreaches: number;
  openTickets: number | null;
  unreadInbox: number | null;
  byStatus: Record<string, number>;
  byDepartment: { code: string; name: string; projects: number; published: number }[];
  registrations: { week: string; count: number }[];
};

function isRecord(value: Json): value is Record<string, Json | undefined> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumberRecord(value: Json | undefined): value is Record<string, number> {
  return (
    isRecord(value ?? null) &&
    Object.values(value ?? {}).every((entry) => typeof entry === "number")
  );
}

function isDepartmentRows(value: Json | undefined): value is AdminDashboardStats["byDepartment"] {
  return (
    Array.isArray(value) &&
    value.every(
      (row) =>
        isRecord(row) &&
        typeof row.code === "string" &&
        typeof row.name === "string" &&
        typeof row.projects === "number" &&
        typeof row.published === "number",
    )
  );
}

function isRegistrationRows(
  value: Json | undefined,
): value is AdminDashboardStats["registrations"] {
  return (
    Array.isArray(value) &&
    value.every(
      (row) => isRecord(row) && typeof row.week === "string" && typeof row.count === "number",
    )
  );
}

function parseAdminDashboardStats(data: Json | null): AdminDashboardStats {
  if (!data || !isRecord(data)) {
    throw new Error("Supabase returned no admin dashboard statistics.");
  }

  const numericFields = [
    "students",
    "projects",
    "pendingReview",
    "published",
    "slaBreaches",
  ] as const;
  if (
    numericFields.some((field) => typeof data[field] !== "number") ||
    (data.openTickets !== null && typeof data.openTickets !== "number") ||
    (data.unreadInbox !== null && typeof data.unreadInbox !== "number") ||
    !isNumberRecord(data.byStatus) ||
    !isDepartmentRows(data.byDepartment) ||
    !isRegistrationRows(data.registrations)
  ) {
    throw new Error("Supabase returned admin dashboard statistics in an invalid format.");
  }

  return {
    students: data.students as number,
    projects: data.projects as number,
    pendingReview: data.pendingReview as number,
    published: data.published as number,
    slaBreaches: data.slaBreaches as number,
    openTickets: data.openTickets as number | null,
    unreadInbox: data.unreadInbox as number | null,
    byStatus: data.byStatus,
    byDepartment: data.byDepartment,
    registrations: data.registrations,
  };
}

export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  const { data, error } = await (await createClient()).rpc("admin_dashboard_stats");
  if (error) {
    throw new Error(`Failed to load admin dashboard statistics: ${error.message}`);
  }
  return parseAdminDashboardStats(data);
}
