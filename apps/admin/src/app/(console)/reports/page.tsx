import { requirePermission } from "@buildx/auth/server";
import { ChartCard } from "@buildx/ui/blocks/chart-card";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatCard } from "@buildx/ui/blocks/stat-card";
import { statusLabel } from "@buildx/ui/blocks/status-badge";
import { BarChart3, ClipboardCheck, FolderKanban, GraduationCap, Rocket } from "lucide-react";
import type { Metadata } from "next";
import { getAdminDashboardStats } from "../../../lib/admin-dashboard";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requirePermission("reports:read");
  await requirePermission("dashboard:read");
  const stats = await getAdminDashboardStats();
  const operationalMetrics = [
    { metric: "SLA breaches", count: stats.slaBreaches },
    ...(stats.openTickets === null ? [] : [{ metric: "Open tickets", count: stats.openTickets }]),
    ...(stats.unreadInbox === null
      ? []
      : [{ metric: "Open inbox threads", count: stats.unreadInbox }]),
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Reports & Analytics"
        description="Live reports for students, projects, review status, and department activity."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" value={stats.students} icon={GraduationCap} />
        <StatCard label="Projects" value={stats.projects} icon={FolderKanban} />
        <StatCard label="Awaiting review" value={stats.pendingReview} icon={ClipboardCheck} />
        <StatCard label="Published" value={stats.published} icon={Rocket} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Projects by department"
          data={stats.byDepartment}
          xKey="code"
          series={[
            { key: "projects", label: "All projects" },
            { key: "published", label: "Published" },
          ]}
        />
        <ChartCard
          title="New sign-ups per week"
          type="area"
          data={stats.registrations}
          xKey="week"
          series={[{ key: "count", label: "Sign-ups" }]}
        />
        <ChartCard
          title="Project status distribution"
          description="Projects by current status"
          data={Object.entries(stats.byStatus).map(([status, count]) => ({
            status: statusLabel(status),
            count,
          }))}
          xKey="status"
          series={[{ key: "count", label: "Projects" }]}
        />
        <ChartCard
          title="Review operations"
          description="Support and review indicators"
          data={operationalMetrics}
          xKey="metric"
          series={[{ key: "count", label: "Current total" }]}
        />
      </div>
    </div>
  );
}
