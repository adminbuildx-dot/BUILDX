"use client";

import type { ApprovalRow } from "@buildx/db/queries/projects";
import { DataTable } from "@buildx/ui/blocks/data-table";
import { StatusBadge, statusLabel } from "@buildx/ui/blocks/status-badge";
import { Badge } from "@buildx/ui/components/badge";
import { hoursBetween, timeAgo } from "@buildx/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { useRouter } from "next/navigation";

const SLA_HOURS = 72;
const PROJECT_STATUSES = [
  "pending",
  "under_review",
  "changes_requested",
  "approved",
  "rejected",
] as const;

const columns: ColumnDef<ApprovalRow, unknown>[] = [
  {
    accessorKey: "title",
    header: "Project",
    cell: ({ row }) => (
      <div className="min-w-0">
        <p className="truncate font-medium">{row.original.title}</p>
        <p className="text-muted-foreground truncate text-xs">
          {row.original.submitter_name} ·{" "}
          <span className="capitalize">{row.original.submission_type}</span>
        </p>
      </div>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    accessorKey: "submitted_at",
    header: "Submitted",
    cell: ({ row }) => {
      const at = row.original.submitted_at;
      if (!at) return <span className="text-muted-foreground">—</span>;
      const waiting = ["pending", "under_review", "changes_requested"].includes(row.original.status)
        ? hoursBetween(at, new Date())
        : 0;
      return (
        <span className="flex items-center gap-2">
          {timeAgo(at)}
          {waiting > SLA_HOURS ? <Badge variant="danger">SLA</Badge> : null}
        </span>
      );
    },
  },
];

export function ApprovalsTable({ data, rowCount }: { data: ApprovalRow[]; rowCount: number }) {
  const router = useRouter();
  return (
    <DataTable
      tableId="admin-approvals"
      columns={columns}
      data={data}
      rowCount={rowCount}
      getRowId={(r) => r.id}
      searchPlaceholder="Search project titles…"
      onRowClick={(r) => router.push(`/approvals/${r.id}`)}
      emptyTitle="Review queue is empty 🎉"
      facets={[
        {
          key: "status",
          title: "Status",
          options: PROJECT_STATUSES.map((s) => ({ label: statusLabel(s), value: s })),
        },
      ]}
    />
  );
}
