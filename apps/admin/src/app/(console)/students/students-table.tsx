"use client";

import type { StudentRow } from "@buildx/db/queries/people";
import { DataTable } from "@buildx/ui/blocks/data-table";
import { formatDate } from "@buildx/utils";
import type { ColumnDef } from "@tanstack/react-table";

const columns: ColumnDef<StudentRow, unknown>[] = [
  {
    accessorKey: "full_name",
    header: "Name",
    cell: ({ row }) => (
      <div className="min-w-0">
        <p className="truncate font-medium">{row.original.full_name ?? "—"}</p>
      </div>
    ),
  },
  { accessorKey: "roll_number", header: "Roll no.", enableSorting: false },
  {
    accessorKey: "created_at",
    header: "Joined",
    cell: ({ row }) => formatDate(row.original.created_at),
  },
];

export function StudentsTable({ data, rowCount }: { data: StudentRow[]; rowCount: number }) {
  return (
    <DataTable
      tableId="admin-students"
      columns={columns}
      data={data}
      rowCount={rowCount}
      getRowId={(r) => r.id}
      searchPlaceholder="Search name or roll number…"
      // TODO(admin): bulk actions (suspend, assign mentor, export) + student detail drawer + impersonation (students:impersonate).
    />
  );
}
