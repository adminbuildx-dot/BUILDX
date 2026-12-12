import { requirePermission } from "@buildx/auth/server";
import { ChartCard } from "@buildx/ui/blocks/chart-card";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatCard } from "@buildx/ui/blocks/stat-card";
import { statusLabel } from "@buildx/ui/blocks/status-badge";
import { getAdminDashboardStats } from "../../lib/admin-dashboard";
import {
  AlarmClock,
  ClipboardCheck,
  FolderKanban,
  GraduationCap,
  LifeBuoy,
  Rocket,
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  await requirePermission("dashboard:read");
  const s = await getAdminDashboardStats();

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Dashboard"
        description="Live overview of BuildX across all departments you can access."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" value={s.students} icon={GraduationCap} />
        <StatCard label="Projects" value={s.projects} icon={FolderKanban} />
        <StatCard
          label="Awaiting review"
          value={s.pendingReview}
          icon={ClipboardCheck}
          hint="SLA targets are not configured in production"
        />
        <StatCard label="Published" value={s.published} icon={Rocket} />
        <StatCard label="SLA breaches" value="—" icon={AlarmClock} />
        <StatCard label="Support tickets" value={s.supportTickets} icon={LifeBuoy} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="New sign-ups per week"
          type="area"
          data={s.registrations}
          xKey="week"
          series={[{ key: "count", label: "Sign-ups" }]}
        />
        <ChartCard
          title="Pipeline"
          description="Projects by status"
          data={Object.entries(s.byStatus).map(([status, n]) => ({
            status: statusLabel(status),
            count: n,
          }))}
          xKey="status"
          series={[{ key: "count", label: "Projects" }]}
        />
      </div>
    </div>
  );
}
