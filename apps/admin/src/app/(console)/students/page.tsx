import { requirePermission } from "@buildx/auth/server";
import { listStudentsForAdmin } from "@buildx/db/queries/people";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { parseTableParams } from "@buildx/utils";
import type { Metadata } from "next";
import { StudentsTable } from "./students-table";

export const metadata: Metadata = { title: "Students" };

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("students:read");
  const params = parseTableParams(await searchParams, ["department", "status"]);
  const { items, total } = await listStudentsForAdmin(await createClient(), params);
  return (
    <div>
      <PageHeader
        title="Students"
        description="Everyone with the student role. RLS limits HoDs and mentors to their department."
      />
      <StudentsTable data={items} rowCount={total} />
    </div>
  );
}
