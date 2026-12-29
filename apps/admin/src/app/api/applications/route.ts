import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAuth } from "@/lib/api-guard";
import {
  ROLE_CODE_PATTERN,
  applicationsCsv,
  isApplicationStage,
  type JoinApplicationRecord,
  type JoinRoleRecord,
} from "@/lib/applications";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { RoleId } from "@/types/buildx";

export const dynamic = "force-dynamic";

const STAFF: RoleId[] = ["super_admin", "admin"];
const PAGE = 1000;
const db = () => createSupabaseAdminClient() as unknown as SupabaseClient;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

type Row = Record<string, unknown>;

const toRole = (row: Row): JoinRoleRecord => ({
  id: String(row.id),
  code: String(row.code),
  title: String(row.title),
  summary: String(row.summary ?? ""),
  isOpen: row.is_open === true,
  closesAt: (row.closes_at as string | null) ?? null,
  createdAt: String(row.created_at),
});

function toApplication(row: Row, roles: Map<string, JoinRoleRecord>): JoinApplicationRecord {
  const role = roles.get(String(row.role_id));
  return {
    id: String(row.id),
    reference: String(row.reference),
    roleId: String(row.role_id),
    roleCode: role?.code ?? "",
    roleTitle: role?.title ?? "",
    fullName: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone),
    rollNumber: String(row.roll_number ?? ""),
    departmentCode: String(row.department_code ?? ""),
    studyYear: (row.study_year as number | null) ?? null,
    skills: String(row.skills ?? ""),
    workUrl: String(row.work_url ?? ""),
    motivation: String(row.motivation),
    source: String(row.source ?? ""),
    stage: isApplicationStage(row.stage) ? row.stage : "new",
    staffNotes: String(row.staff_notes ?? ""),
    emailState: row.email_confirmed_at
      ? "Confirmed"
      : row.email_status === "sent"
        ? "Not confirmed"
        : "Email not sent",
    createdAt: String(row.created_at),
  };
}

async function loadAll() {
  const roleRes = await db().from("buildx_join_roles").select("*").order("created_at");
  if (roleRes.error) throw new Error(roleRes.error.message);
  const roles = (roleRes.data as Row[]).map(toRole);
  const byId = new Map(roles.map((role) => [role.id, role]));
  const applications: JoinApplicationRecord[] = [];
  // The database returns at most 1,000 rows per request.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from("buildx_join_applications")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    applications.push(...(data as Row[]).map((row) => toApplication(row, byId)));
    if (data.length < PAGE) break;
  }
  return { roles, applications };
}

async function audit(actorId: string, summary: string, table: string, entityId?: string) {
  await db().from("buildx_audit_logs").insert({
    actor_id: actorId,
    action: "Settings Updated",
    entity_table: table,
    entity_id: entityId,
    metadata: { summary },
  });
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, { allowedRoles: STAFF });
  if (auth.errorResponse) return auth.errorResponse;
  try {
    const all = await loadAll();
    if (req.nextUrl.searchParams.get("format") !== "csv") return NextResponse.json(all);
    await audit(
      auth.user.id,
      `Exported ${all.applications.length} team applications.`,
      "buildx_join_applications",
    );
    return new NextResponse(applicationsCsv(all.applications), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="buildx-applications.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Applications not loaded:", err instanceof Error ? err.message : err);
    return fail("Applications could not be loaded.", 500);
  }
}

function readRole(body: Row) {
  const title = String(body.title ?? "").trim();
  const summary = String(body.summary ?? "").trim();
  const closesAt = body.closesAt ? new Date(String(body.closesAt)) : null;
  if (title.length < 3 || title.length > 80) return "Enter a role title of 3 to 80 characters.";
  if (summary.length > 1200) return "Keep the description under 1,200 characters.";
  if (closesAt && Number.isNaN(closesAt.getTime())) return "Enter a valid closing date.";
  return {
    title,
    summary,
    is_open: body.isOpen !== false,
    closes_at: closesAt?.toISOString() ?? null,
  };
}

/** Creates a role. */
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: STAFF });
  if (auth.errorResponse) return auth.errorResponse;
  const body = (await req.json().catch(() => ({}))) as Row;
  const code = String(body.code ?? "")
    .trim()
    .toUpperCase();
  if (!ROLE_CODE_PATTERN.test(code)) return fail("Use a code like BX-WEB or BX-WEB-02.");
  const role = readRole(body);
  if (typeof role === "string") return fail(role);
  const { data, error } = await db()
    .from("buildx_join_roles")
    .insert({ ...role, code, created_by: auth.user.id })
    .select("*")
    .single();
  if (error) {
    return error.code === "23505"
      ? fail(`${code} is already used by another role.`, 409)
      : fail("The role could not be created.", 500);
  }
  await audit(auth.user.id, `Created team role ${code}.`, "buildx_join_roles", String(data.id));
  return NextResponse.json({ role: toRole(data as Row) }, { status: 201 });
}

/** Updates a role, or an application's stage and notes. */
export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: STAFF });
  if (auth.errorResponse) return auth.errorResponse;
  const body = (await req.json().catch(() => ({}))) as Row;
  const id = String(body.id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("The record was not found.", 404);

  if (body.type === "role") {
    const role = readRole(body);
    if (typeof role === "string") return fail(role);
    const { data, error } = await db()
      .from("buildx_join_roles")
      .update(role)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error || !data) return fail("The role could not be saved.", error ? 500 : 404);
    await audit(auth.user.id, `Updated team role ${data.code}.`, "buildx_join_roles", id);
    return NextResponse.json({ role: toRole(data as Row) });
  }

  if (!isApplicationStage(body.stage)) return fail("Choose a valid stage.");
  const { data, error } = await db()
    .from("buildx_join_applications")
    .update({
      stage: body.stage,
      staff_notes: String(body.staffNotes ?? "")
        .trim()
        .slice(0, 2000),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("reference")
    .maybeSingle();
  if (error || !data) return fail("The application could not be saved.", error ? 500 : 404);
  await audit(
    auth.user.id,
    `Moved application ${data.reference} to ${body.stage.replace("_", " ")}.`,
    "buildx_join_applications",
    id,
  );
  return NextResponse.json({ ok: true });
}

/** Permanently removes one application, for example when the applicant asks. */
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, { requireOrigin: true, allowedRoles: ["super_admin"] });
  if (auth.errorResponse) return auth.errorResponse;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("The application was not found.", 404);
  const { data, error } = await db()
    .from("buildx_join_applications")
    .delete()
    .eq("id", id)
    .select("reference")
    .maybeSingle();
  if (error || !data) return fail("The application could not be deleted.", error ? 500 : 404);
  await audit(
    auth.user.id,
    `Deleted application ${data.reference}.`,
    "buildx_join_applications",
    id,
  );
  return NextResponse.json({ ok: true });
}
