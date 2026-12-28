import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isValidEmailLookupPrefix } from "@/lib/utils";

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_,()]/g, "");
}

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured.", members: [] },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Supabase client unavailable.", members: [] },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required.", members: [] },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("email") ?? searchParams.get("q") ?? "").trim().toLowerCase();

  if (!isValidEmailLookupPrefix(rawQuery)) {
    return NextResponse.json({
      ok: true,
      requiresBranchOrEmail: true,
      members: [],
    });
  }

  const escaped = escapeIlikePattern(rawQuery);
  if (escaped.length < 2) {
    return NextResponse.json({
      ok: true,
      requiresBranchOrEmail: true,
      members: [],
    });
  }

  const adminClient = createAdminSupabaseClient();
  const dbClient = adminClient ?? supabase;

  const runProfileLookup = (client: typeof dbClient) =>
    client
      .from("profiles")
      .select(
        "id, full_name, roll_number, username, email, department_code, avatar_url, role, student_registry_id",
      )
      .neq("id", user.id)
      .or(
        `email.ilike.%${escaped}%,full_name.ilike.%${escaped}%,roll_number.ilike.%${escaped}%,username.ilike.%${escaped}%`,
      )
      .limit(100);

  let { data: profileRows, error } = await runProfileLookup(dbClient);
  if (error && adminClient) {
    ({ data: profileRows, error } = await runProfileLookup(supabase));
  }

  if (error) {
    return NextResponse.json({ ok: false, error: error.message, members: [] }, { status: 500 });
  }

  // Also check student_registry so classmates registered in directory whose profile email was empty
  // or matched via college_email / roll_number are always discoverable
  const [regMatchRes, deptsRes] = await Promise.all([
    dbClient
      .from("student_registry")
      .select("id, roll_number, college_email, department_id, academic_year, is_active")
      .eq("is_active", true)
      .or(`college_email.ilike.%${escaped}%,roll_number.ilike.%${escaped}%`)
      .limit(100),
    dbClient.from("departments").select("id, code, department_code"),
  ]);

  const deptCodeById = new Map<string, string>();
  for (const d of deptsRes.data ?? []) {
    const code = ((d.code as string | null) || (d.department_code as string | null) || "").trim();
    if (d.id && code) deptCodeById.set(d.id as string, code);
  }

  const regById = new Map<
    string,
    { id: string; roll_number: string; college_email: string; department_id: string | null }
  >();
  for (const r of regMatchRes.data ?? []) {
    regById.set(r.id as string, {
      id: r.id as string,
      roll_number: (r.roll_number as string) ?? "",
      college_email: (r.college_email as string) ?? "",
      department_id: (r.department_id as string | null) ?? null,
    });
  }

  // Pull any additional profiles linked to matched student_registry rows
  const matchedRegIds = [...regById.keys()];
  let linkedProfiles: typeof profileRows = [];
  if (matchedRegIds.length > 0) {
    const { data: extraProfs } = await dbClient
      .from("profiles")
      .select(
        "id, full_name, roll_number, username, email, department_code, avatar_url, role, student_registry_id",
      )
      .neq("id", user.id)
      .in("student_registry_id", matchedRegIds);
    linkedProfiles = extraProfs ?? [];
  }

  // Fetch missing student_registry rows for profiles that don't have email populated yet
  const missingRegIds = [
    ...new Set(
      [...(profileRows ?? []), ...linkedProfiles]
        .filter(
          (p) => !p.email && p.student_registry_id && !regById.has(p.student_registry_id as string),
        )
        .map((p) => p.student_registry_id as string),
    ),
  ];
  if (missingRegIds.length > 0) {
    const { data: extraRegs } = await dbClient
      .from("student_registry")
      .select("id, roll_number, college_email, department_id")
      .in("id", missingRegIds);
    for (const r of extraRegs ?? []) {
      regById.set(r.id as string, {
        id: r.id as string,
        roll_number: (r.roll_number as string) ?? "",
        college_email: (r.college_email as string) ?? "",
        department_id: (r.department_id as string | null) ?? null,
      });
    }
  }

  const resultsById = new Map<
    string,
    {
      id: string;
      fullName: string;
      rollNumber: string;
      username: string;
      email: string;
      departmentCode: string | null;
      avatarUrl: string | null;
    }
  >();
  const seenEmails = new Set<string>();
  if (user.email) seenEmails.add(user.email.trim().toLowerCase());

  for (const row of [...(profileRows ?? []), ...linkedProfiles]) {
    const id = row.id as string;
    if (!id || id === user.id || resultsById.has(id)) continue;
    const role = String(row.role ?? "student").toLowerCase();
    if (["super_admin", "admin", "buildx_admin", "principal", "hod"].includes(role)) continue;

    const reg = row.student_registry_id
      ? regById.get(row.student_registry_id as string)
      : undefined;
    let resolvedEmail = ((row.email as string | null) || reg?.college_email || "")
      .trim()
      .toLowerCase();

    if (!resolvedEmail && adminClient) {
      const { data: authLookup } = await adminClient.auth.admin.getUserById(id);
      if (authLookup?.user?.email) {
        resolvedEmail = authLookup.user.email.trim().toLowerCase();
        await adminClient.from("profiles").update({ email: resolvedEmail }).eq("id", id);
      }
    }
    if (!resolvedEmail) continue;

    seenEmails.add(resolvedEmail);
    const fullName =
      ((row.full_name as string | null) ?? "").trim() ||
      resolvedEmail.split("@")[0] ||
      "BuildX Student";
    const rollNumber = ((row.roll_number as string | null) || reg?.roll_number || "").trim();
    const deptCode =
      ((row.department_code as string | null) ?? "").trim() ||
      (reg?.department_id ? (deptCodeById.get(reg.department_id) ?? null) : null);

    resultsById.set(id, {
      id,
      fullName,
      rollNumber,
      username: ((row.username as string | null) ?? "").trim(),
      email: resolvedEmail,
      departmentCode: deptCode,
      avatarUrl: (row.avatar_url as string | null) ?? null,
    });
  }

  // Include active student_registry entries not yet linked to a profile row so classmates in the
  // official college registry are also selectable by email/roll number
  for (const reg of regById.values()) {
    const emailLower = reg.college_email.trim().toLowerCase();
    if (!emailLower || seenEmails.has(emailLower)) continue;
    seenEmails.add(emailLower);
    const deptCode = reg.department_id ? (deptCodeById.get(reg.department_id) ?? null) : null;
    resultsById.set(`reg:${reg.id}`, {
      id: `reg:${reg.id}`,
      fullName: `${reg.roll_number} (${emailLower.split("@")[0]})`,
      rollNumber: reg.roll_number,
      username: reg.roll_number.toLowerCase(),
      email: emailLower,
      departmentCode: deptCode,
      avatarUrl: null,
    });
  }

  const members = [...resultsById.values()].sort((a, b) =>
    a.email.localeCompare(b.email, undefined, { numeric: true, sensitivity: "base" }),
  );

  return NextResponse.json({
    ok: true,
    requiresBranchOrEmail: false,
    members,
  });
}
