import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { computeProjectSubmissionsLast6Months } from "@/lib/analytics";
import {
  createEmptyBuildXState,
  DEFAULT_PLATFORM_SETTINGS,
  SYSTEM_ROLES,
} from "@/lib/config/platform";
import {
  sanitizePrincipalForViewer,
  sanitizeStudentForViewer,
  sanitizeUserAccountForViewer,
} from "@/lib/privacy";
import { isStudentAssociatedWithProject } from "@/lib/permissions";
import { pickHighestRole } from "@/lib/supabase/auth";
import { hasSupabaseAdminEnv, SupabaseConfigError } from "@/lib/supabase/env";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  ActivityItem,
  AuditActionType,
  AuditActorRole,
  AuditLogEntry,
  AuditLogScope,
  BuildXState,
  Department,
  EmailCampaignLog,
  EmailTemplate,
  EmailTemplateCategory,
  EventSummaryStats,
  MailMessage,
  MailRecipientRef,
  NotificationItem,
  PlatformSettings,
  Principal,
  ProjectComment,
  ProjectContributor,
  ProjectStatus,
  ProjectSubmission,
  RoleId,
  Student,
  TicketSummaryStats,
  UserAccount,
} from "@/types/buildx";

function mapDbProjectStatus(status: string): ProjectStatus {
  switch (status) {
    case "under_review":
      return "Under Review";
    case "changes_requested":
    case "revision_required":
      return "Revision Required";
    case "approved":
    case "published":
    case "featured":
      return "Approved";
    case "rejected":
      return "Rejected";
    default:
      return "Pending";
  }
}

function roleToActorLabel(role: RoleId): AuditActorRole {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "admin":
      return "Admin";
    case "principal":
      return "Principal";
    case "hod":
      return "HOD";
    case "organization_lead":
      return "Organization Lead";
    case "domain_lead":
      return "Domain Lead";
    default:
      return "Student";
  }
}

function parseYearNumber(academicYear: string | null | undefined): 1 | 2 | 3 | 4 {
  const n = Number.parseInt(String(academicYear ?? "1").replace(/\D/g, ""), 10);
  if (n === 2 || n === 3 || n === 4) return n;
  return 1;
}

export async function loadSupabaseBuildXState(
  currentUser?: UserAccount | null,
): Promise<BuildXState> {
  const empty = createEmptyBuildXState();

  if (!currentUser) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data: settingsRows } = await supabase
        .from("buildx_platform_settings")
        .select("setting_key, setting_value");

      const generalRow = (settingsRows ?? []).find((r) => r.setting_key === "general");
      if (generalRow && generalRow.setting_value && typeof generalRow.setting_value === "object") {
        const general = generalRow.setting_value as Partial<PlatformSettings["general"]>;
        return {
          ...empty,
          settings: {
            ...DEFAULT_PLATFORM_SETTINGS,
            general: { ...DEFAULT_PLATFORM_SETTINGS.general, ...general },
          },
          hasCustomPassword: true,
        };
      }
    } catch (err) {
      if (err instanceof SupabaseConfigError) {
        throw err;
      }
    }
    return { ...empty, hasCustomPassword: true };
  }

  const isStaff = [
    "super_admin",
    "admin",
    "principal",
    "hod",
    "organization_lead",
    "domain_lead",
  ].includes(currentUser.role);
  const supabase =
    isStaff && hasSupabaseAdminEnv()
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();

  const [
    settingsRes,
    departmentsRes,
    profilesRes,
    rolesRes,
    registryRes,
    eduRes,
    projectsRes,
    membersRes,
    reviewEventsRes,
    changeReqRes,
    auditRes,
    notificationsRes,
    emailTemplatesRes,
    outboxRes,
    orgsCountRes,
    eventsRes,
    regsCountRes,
    certsCountRes,
    ticketsRes,
    applicationsRes,
  ] = await Promise.all([
    supabase.from("buildx_platform_settings").select("setting_key, setting_value"),
    supabase.from("departments").select("*").order("department_code"),
    supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    supabase.from("user_roles").select("*"),
    supabase.from("student_registry").select("*"),
    supabase.from("education_details").select("*"),
    supabase.from("projects").select("*").order("submitted_at", { ascending: false }),
    supabase.from("project_members").select("*"),
    supabase.from("project_review_events").select("*").order("created_at", { ascending: true }),
    supabase
      .from("project_change_requests")
      .select("*")
      .order("requested_at", { ascending: false }),
    isStaff
      ? supabase
          .from("buildx_audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [] }),
    supabase
      .from("buildx_notifications")
      .select("*")
      .eq("recipient_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(50),
    isStaff
      ? supabase.from("email_templates").select("*").order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    isStaff
      ? supabase
          .from("email_outbox")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [] }),
    supabase.from("buildx_organizations").select("id", { count: "exact", head: true }),
    supabase.from("buildx_events").select("id, status"),
    supabase.from("buildx_event_registrations").select("id", { count: "exact", head: true }),
    supabase.from("buildx_certificates").select("id", { count: "exact", head: true }),
    supabase.from("buildx_support_tickets").select("id, status, assigned_to, category"),
    (currentUser.role === "super_admin" || currentUser.role === "admin") && hasSupabaseAdminEnv()
      ? (createSupabaseAdminClient() as unknown as SupabaseClient)
          .from("buildx_join_applications")
          .select("id", { count: "exact", head: true })
          .eq("stage", "new")
      : Promise.resolve({ count: 0 }),
  ]);

  const settingsMap = new Map<string, unknown>();
  for (const row of settingsRes.data ?? []) {
    settingsMap.set(row.setting_key, row.setting_value);
  }
  const settings: PlatformSettings = {
    general: {
      ...DEFAULT_PLATFORM_SETTINGS.general,
      ...((settingsMap.get("general") as Partial<PlatformSettings["general"]>) ?? {}),
    },
    notifications: {
      ...DEFAULT_PLATFORM_SETTINGS.notifications,
      ...((settingsMap.get("notifications") as Partial<PlatformSettings["notifications"]>) ?? {}),
    },
    email: {
      ...DEFAULT_PLATFORM_SETTINGS.email,
      ...((settingsMap.get("email") as Partial<PlatformSettings["email"]>) ?? {}),
    },
    security: {
      ...DEFAULT_PLATFORM_SETTINGS.security,
      ...((settingsMap.get("security") as Partial<PlatformSettings["security"]>) ?? {}),
    },
  };

  const deptById = new Map<string, { id: string; code: string; name: string; createdAt: string }>();
  for (const d of departmentsRes.data ?? []) {
    deptById.set(d.id, {
      id: d.id,
      code: d.department_code,
      name: d.department_name,
      createdAt: d.created_at,
    });
  }

  const rolesByUser = new Map<string, string[]>();
  for (const r of rolesRes.data ?? []) {
    const list = rolesByUser.get(r.user_id) ?? [];
    list.push(r.role);
    rolesByUser.set(r.user_id, list);
  }

  const regById = new Map((registryRes.data ?? []).map((r) => [r.id, r]));
  const regByRoll = new Map((registryRes.data ?? []).map((r) => [r.roll_number.toLowerCase(), r]));
  const eduByUser = new Map((eduRes.data ?? []).map((e) => [e.user_id, e]));
  const profileById = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));

  const users: UserAccount[] = (profilesRes.data ?? []).map((p) => {
    const pExt = p as Record<string, unknown>;
    const role = pickHighestRole([
      ...(rolesByUser.get(p.id) ?? []),
      ...(typeof pExt.role === "string" ? [pExt.role] : []),
    ]);
    const reg =
      (p.student_registry_id ? regById.get(p.student_registry_id) : undefined) ??
      (p.roll_number ? regByRoll.get(p.roll_number.toLowerCase()) : undefined);
    const dept =
      (reg?.department_id ? deptById.get(reg.department_id) : undefined) ??
      (typeof pExt.department_id === "string" ? deptById.get(pExt.department_id) : undefined);
    const portalEmail =
      typeof pExt.email === "string" && pExt.email.trim() ? pExt.email.trim() : undefined;
    const portalDeptCode =
      typeof pExt.department_code === "string" && pExt.department_code.trim()
        ? pExt.department_code.trim()
        : undefined;
    const portalPhone =
      typeof pExt.phone === "string" && pExt.phone.trim() ? pExt.phone.trim() : undefined;
    return sanitizeUserAccountForViewer(
      {
        id: p.id,
        name: p.full_name?.trim() || p.roll_number || "BuildX User",
        email:
          reg?.college_email ?? portalEmail ?? (p.id === currentUser.id ? currentUser.email : ""),
        role,
        title: p.headline ?? undefined,
        departmentCode: dept?.code ?? portalDeptCode,
        departmentScopes: (dept?.code ?? portalDeptCode) ? [(dept?.code ?? portalDeptCode)!] : [],
        studentId: p.roll_number ?? undefined,
        phone: p.phone_number ?? portalPhone ?? undefined,
        active: reg ? reg.is_active : true,
        hasPassword: true,
        createdAt: p.created_at,
      },
      currentUser,
    );
  });

  const userById = new Map(users.map((u) => [u.id, u]));

  // Project members and review events aggregation
  const membersByProject = new Map<string, ProjectContributor[]>();
  const projectCountByStudent = new Map<string, number>();
  for (const m of membersRes.data ?? []) {
    const mExt = m as Record<string, unknown>;
    const memberUid =
      (typeof m.student_id === "string" && m.student_id) ||
      (typeof mExt.user_id === "string" ? mExt.user_id : "");
    if (!memberUid) continue;
    const prof = profileById.get(memberUid);
    const usr = userById.get(memberUid);
    const list = membersByProject.get(m.project_id) ?? [];
    const memberName =
      (typeof mExt.name === "string" && mExt.name.trim()) ||
      prof?.full_name ||
      usr?.name ||
      "Student";
    const memberRoll =
      (typeof mExt.roll_number === "string" && mExt.roll_number.trim()) ||
      prof?.roll_number ||
      usr?.studentId ||
      "";
    const isLeader = m.member_role === "leader" || m.member_role === "lead" || mExt.role === "lead";
    list.push({
      name: memberName,
      studentId: memberRoll,
      email: usr?.email ?? "",
      role: isLeader ? "Leader" : "Contributor",
    });
    membersByProject.set(m.project_id, list);
    projectCountByStudent.set(memberUid, (projectCountByStudent.get(memberUid) ?? 0) + 1);
  }

  const eventsByProject = new Map<string, typeof reviewEventsRes.data>();
  for (const ev of reviewEventsRes.data ?? []) {
    const arr = eventsByProject.get(ev.project_id) ?? [];
    arr.push(ev);
    eventsByProject.set(ev.project_id, arr);
  }

  const reqsByProject = new Map<string, typeof changeReqRes.data>();
  for (const cr of changeReqRes.data ?? []) {
    const arr = reqsByProject.get(cr.project_id) ?? [];
    arr.push(cr);
    reqsByProject.set(cr.project_id, arr);
  }

  const deptNameByCode = new Map([...deptById.values()].map((d) => [d.code, d.name]));

  const visibleProjectRows = (projectsRes.data ?? []).filter(
    (p) => (p.status ?? "").toLowerCase() !== "draft",
  );

  const projects: ProjectSubmission[] = visibleProjectRows.map((p, idx) => {
    const pExt = p as Record<string, unknown>;
    const ownerUid = p.submitted_by || (typeof pExt.owner_id === "string" ? pExt.owner_id : "");
    const submitter = userById.get(ownerUid);
    const submitterProf = profileById.get(ownerUid);
    const contributors = membersByProject.get(p.id) ?? [];
    const deptCode =
      (typeof pExt.department_code === "string" && pExt.department_code.trim()) ||
      submitter?.departmentCode ||
      "GEN";
    const revEvents = eventsByProject.get(p.id) ?? [];
    const changeReqs = reqsByProject.get(p.id) ?? [];

    const comments: ProjectComment[] = [
      ...revEvents
        .filter((ev) => ev.comments)
        .map((ev) => {
          const reviewer = ev.reviewer_id ? userById.get(ev.reviewer_id) : undefined;
          return {
            id: ev.id,
            author: reviewer?.name ?? "Reviewer",
            role: roleToActorLabel(reviewer?.role ?? "admin"),
            text: ev.comments ?? "",
            timestamp: ev.created_at.slice(0, 16).replace("T", " "),
          };
        }),
      ...changeReqs.map((cr) => {
        const reqUser = userById.get(cr.requested_by);
        return {
          id: cr.id,
          author: reqUser?.name ?? "Reviewer",
          role: roleToActorLabel(reqUser?.role ?? "admin"),
          text: cr.request_details,
          timestamp: cr.requested_at.slice(0, 16).replace("T", " "),
        };
      }),
    ];

    return {
      id: p.id,
      code: `PR${idx + 1}`,
      title: p.title,
      category: p.category ?? "General",
      studentName: submitterProf?.full_name ?? submitter?.name ?? "Student",
      studentId:
        submitterProf?.roll_number ??
        submitter?.studentId ??
        (ownerUid ? ownerUid.slice(0, 8) : "STUDENT"),
      contributors,
      departmentCode: deptCode,
      departmentName: deptNameByCode.get(deptCode) ?? deptCode,
      supervisor: "Faculty Mentor",
      submittedDate: (
        p.submitted_at ??
        (typeof pExt.created_at === "string" ? pExt.created_at : null) ??
        p.updated_at ??
        new Date().toISOString()
      ).slice(0, 10),
      status: mapDbProjectStatus(p.status),
      reviewClaimedById:
        (p as { review_claimed_by?: string | null }).review_claimed_by ?? undefined,
      reviewClaimedByName: userById.get(
        (p as { review_claimed_by?: string | null }).review_claimed_by ?? "",
      )?.name,
      abstract: p.description,
      documents: [],
      comments,
      history: revEvents.map((ev) => {
        const reviewer = ev.reviewer_id ? userById.get(ev.reviewer_id) : undefined;
        return {
          id: ev.id,
          action: ev.action,
          actor: reviewer?.name ?? "Reviewer",
          timestamp: ev.created_at.slice(0, 16).replace("T", " "),
          note: ev.comments ?? undefined,
        };
      }),
    };
  });

  const studentDirMeta =
    (settingsMap.get("student_directory_meta") as Record<
      string,
      { name?: string; phone?: string; gpa?: string; status?: "Active" | "Inactive" | "Suspended" }
    >) ?? {};
  const principalDirectory = Array.isArray(settingsMap.get("principal_directory"))
    ? (settingsMap.get("principal_directory") as Principal[])
    : [];
  const deptHodDir =
    (settingsMap.get("department_hod_directory") as Record<
      string,
      {
        hodName?: string;
        hodEmail?: string;
        establishedYear?: number;
        building?: string;
        status?: "Active" | "Inactive";
      }
    >) ?? {};

  const staffUserIds = new Set(
    users
      .filter((u) => ["super_admin", "admin", "principal", "hod"].includes(u.role))
      .map((u) => u.id),
  );
  type ProfileRowItem = NonNullable<typeof profilesRes.data>[number];
  const profileByRegId = new Map<string, ProfileRowItem>();
  const profileByRoll = new Map<string, ProfileRowItem>();
  for (const p of profilesRes.data ?? []) {
    if (p.student_registry_id) profileByRegId.set(p.student_registry_id, p);
    if (p.roll_number) profileByRoll.set(p.roll_number.trim().toUpperCase(), p);
  }

  const studentsById = new Map<string, Student>();

  for (const reg of registryRes.data ?? []) {
    const rollKey = reg.roll_number.trim().toUpperCase();
    const prof = profileByRegId.get(reg.id) ?? profileByRoll.get(rollKey);
    if (prof && staffUserIds.has(prof.id)) continue;
    if ((reg.academic_year ?? "").toLowerCase() === "staff") continue;

    const meta = studentDirMeta[reg.id] ?? studentDirMeta[rollKey] ?? {};
    const dept = reg.department_id ? deptById.get(reg.department_id) : undefined;
    const studentIdKey = prof?.id ?? reg.id;
    const edu = eduByUser.get(studentIdKey);
    const resolvedStatus = meta.status ?? (reg.is_active ? "Active" : "Inactive");

    const pExt = (prof ?? {}) as Record<string, unknown>;
    const portalEmail =
      typeof pExt.email === "string" && pExt.email.trim() ? pExt.email.trim() : undefined;
    const portalPhone =
      typeof pExt.phone === "string" && pExt.phone.trim() ? pExt.phone.trim() : undefined;
    const portalDeptCode =
      typeof pExt.department_code === "string" && pExt.department_code.trim()
        ? pExt.department_code.trim()
        : undefined;
    studentsById.set(
      studentIdKey,
      sanitizeStudentForViewer(
        {
          id: studentIdKey,
          name:
            prof?.full_name?.trim() ||
            meta.name?.trim() ||
            reg.college_email.split("@")[0] ||
            reg.roll_number,
          email: portalEmail ?? reg.college_email,
          studentId: (prof?.roll_number?.trim() || rollKey).toUpperCase(),
          departmentCode: portalDeptCode ?? dept?.code ?? "GEN",
          year: parseYearNumber(
            (typeof pExt.study_year === "number" ? String(pExt.study_year) : undefined) ??
              reg.academic_year ??
              edu?.semester,
          ),
          status: resolvedStatus,
          joinedDate: (prof?.created_at ?? reg.created_at).slice(0, 10),
          phone: portalPhone || prof?.phone_number || meta.phone || undefined,
          gpa: meta.gpa || undefined,
          projectsCount: prof ? (projectCountByStudent.get(prof.id) ?? 0) : 0,
          username: typeof pExt.username === "string" ? pExt.username : undefined,
          bio: prof?.bio ?? undefined,
          avatarUrl:
            (typeof pExt.avatar_url === "string" ? pExt.avatar_url : prof?.avatar_path) ??
            undefined,
          graduationYear:
            typeof pExt.graduation_year === "number" ? pExt.graduation_year : undefined,
          skills: Array.isArray(pExt.skills) ? (pExt.skills as string[]) : undefined,
          githubUrl: typeof pExt.github_url === "string" ? pExt.github_url : undefined,
          linkedinUrl: typeof pExt.linkedin_url === "string" ? pExt.linkedin_url : undefined,
          portfolioUrl: typeof pExt.portfolio_url === "string" ? pExt.portfolio_url : undefined,
          openToCollab: typeof pExt.open_to_collab === "boolean" ? pExt.open_to_collab : undefined,
        },
        currentUser,
      ),
    );
  }

  for (const u of users) {
    if (u.role !== "student" || studentsById.has(u.id)) continue;
    const reg = u.studentId ? regByRoll.get(u.studentId.toLowerCase()) : undefined;
    const edu = eduByUser.get(u.id);
    const prof = profileById.get(u.id);
    const pExt = (prof ?? {}) as Record<string, unknown>;
    studentsById.set(
      u.id,
      sanitizeStudentForViewer(
        {
          id: u.id,
          name: u.name,
          email: u.email,
          studentId: u.studentId ?? u.id.slice(0, 8).toUpperCase(),
          departmentCode: u.departmentCode ?? "GEN",
          year: parseYearNumber(
            (typeof pExt.study_year === "number" ? String(pExt.study_year) : undefined) ??
              reg?.academic_year ??
              edu?.semester,
          ),
          status: u.active ? "Active" : "Inactive",
          joinedDate: u.createdAt.slice(0, 10),
          phone: u.phone,
          projectsCount: projectCountByStudent.get(u.id) ?? 0,
          username: typeof pExt.username === "string" ? pExt.username : undefined,
          bio: prof?.bio ?? undefined,
          avatarUrl:
            (typeof pExt.avatar_url === "string" ? pExt.avatar_url : prof?.avatar_path) ??
            undefined,
          graduationYear:
            typeof pExt.graduation_year === "number" ? pExt.graduation_year : undefined,
          skills: Array.isArray(pExt.skills) ? (pExt.skills as string[]) : undefined,
          githubUrl: typeof pExt.github_url === "string" ? pExt.github_url : undefined,
          linkedinUrl: typeof pExt.linkedin_url === "string" ? pExt.linkedin_url : undefined,
          portfolioUrl: typeof pExt.portfolio_url === "string" ? pExt.portfolio_url : undefined,
          openToCollab: typeof pExt.open_to_collab === "boolean" ? pExt.open_to_collab : undefined,
        },
        currentUser,
      ),
    );
  }

  const students: Student[] = [...studentsById.values()];

  // Principals list (merge role='principal' profiles + persisted principal_directory entries)
  const principalsByEmail = new Map<string, Principal>();
  for (const dirEntry of principalDirectory) {
    principalsByEmail.set(
      dirEntry.email.trim().toLowerCase(),
      sanitizePrincipalForViewer(dirEntry, currentUser),
    );
  }
  for (const u of users) {
    if (u.role !== "principal") continue;
    const emailKey = u.email.trim().toLowerCase();
    if (!emailKey || principalsByEmail.has(emailKey)) continue;
    principalsByEmail.set(
      emailKey,
      sanitizePrincipalForViewer(
        {
          id: u.id,
          name: u.name,
          email: u.email,
          institution: settings.general.platformName || "BuildX SVCE",
          phone: u.phone ?? "",
          joinedDate: u.createdAt.slice(0, 10),
          active: u.active,
        },
        currentUser,
      ),
    );
  }
  const principals: Principal[] = [...principalsByEmail.values()];

  // Departments with aggregated counts and HOD info
  const hodByDept = new Map<string, UserAccount>();
  for (const u of users) {
    if (u.role === "hod" && u.departmentCode) {
      hodByDept.set(u.departmentCode, u);
    }
  }
  const departments: Department[] = [...deptById.values()].map((d) => {
    const hod = hodByDept.get(d.code);
    const meta = deptHodDir[d.code] ?? {};
    return {
      id: d.id,
      code: d.code,
      name: d.name,
      establishedYear: meta.establishedYear ?? (new Date(d.createdAt).getFullYear() || 2024),
      hodName: meta.hodName ?? hod?.name ?? null,
      hodEmail: meta.hodEmail ?? hod?.email ?? null,
      studentCount: students.filter((s) => s.departmentCode === d.code).length,
      projectCount: projects.filter((p) => p.departmentCode === d.code).length,
      status: meta.status ?? "Active",
      building: meta.building ?? "Main Academic Block",
    };
  });

  // Scope projects/students for HOD or Student
  const visibleProjects =
    currentUser.role === "hod"
      ? projects.filter((p) =>
          (currentUser.departmentScopes?.length
            ? currentUser.departmentScopes
            : currentUser.departmentCode
              ? [currentUser.departmentCode]
              : []
          ).includes(p.departmentCode),
        )
      : currentUser.role === "student"
        ? projects.filter((p) => isStudentAssociatedWithProject(currentUser, p))
        : projects;

  const auditLogs: AuditLogEntry[] = (auditRes.data ?? []).map((a) => {
    const actorUser = a.actor_id ? userById.get(a.actor_id) : undefined;
    const meta = (a.metadata ?? {}) as Record<string, unknown>;
    return {
      id: a.id,
      actor: actorUser?.name ?? String(meta.actor_email ?? "System"),
      actorRole: actorUser ? roleToActorLabel(actorUser.role) : "Admin",
      scope: "admin" as AuditLogScope,
      action: a.action as AuditActionType,
      summary: String(meta.summary ?? `${a.action} on ${a.entity_table ?? "record"}`),
      timestamp: a.created_at.slice(0, 16).replace("T", " "),
      departmentCode: actorUser?.departmentCode,
      affectedEntity: a.entity_id ?? a.entity_table ?? "Platform",
    };
  });

  const activities: ActivityItem[] = auditLogs.slice(0, 10).map((log) => ({
    id: log.id,
    actor: log.actor,
    action: log.action,
    target: log.affectedEntity ?? log.summary,
    timeLabel: log.timestamp,
  }));

  const notifications: NotificationItem[] = (notificationsRes.data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    description: n.message ?? "",
    timeLabel: n.created_at.slice(0, 16).replace("T", " "),
    read: n.is_read,
    targetRoute: "/",
  }));

  const emailTemplates: EmailTemplate[] = (emailTemplatesRes.data ?? []).map((t) => ({
    id: t.id,
    title: t.template_key,
    category: "Academic Notice" as EmailTemplateCategory,
    description: t.subject_template,
    subject: t.subject_template,
    body: t.text_template ?? t.html_template ?? "",
    createdAt: t.updated_at.slice(0, 16).replace("T", " "),
    updatedAt: t.updated_at.slice(0, 16).replace("T", " "),
    createdBy: "Admin",
  }));

  const emailLogs: EmailCampaignLog[] = (outboxRes.data ?? []).map((o) => ({
    id: o.id,
    subject: o.subject,
    audienceSummary: o.to_email,
    recipientCount: 1,
    sentAt: (o.sent_at ?? o.created_at).slice(0, 16).replace("T", " "),
    senderEmail: settings.email.senderEmail,
    status: "Sent" as const,
    deliveryMode: "server_queue",
    sampleRecipients: [o.to_email],
  }));

  const mailbox: MailMessage[] = (outboxRes.data ?? []).map((o) => {
    const p =
      o.payload && typeof o.payload === "object" && !Array.isArray(o.payload)
        ? (o.payload as Record<string, unknown>)
        : {};
    const statusLower = (o.status ?? "").toLowerCase();
    const isInbound =
      p.direction === "inbound" || p.folder === "inbox" || statusLower === "received";
    const folder: MailMessage["folder"] =
      statusLower === "draft"
        ? "drafts"
        : statusLower === "archived"
          ? "trash"
          : isInbound
            ? "inbox"
            : "sent";
    const recipients: MailRecipientRef[] =
      Array.isArray(p.recipients) && p.recipients.length > 0
        ? p.recipients
            .map((entry): MailRecipientRef | null => {
              if (typeof entry === "string" && entry.trim()) {
                return { name: entry.trim(), email: entry.trim() };
              }
              if (
                entry &&
                typeof entry === "object" &&
                typeof (entry as { email?: unknown }).email === "string"
              ) {
                const obj = entry as {
                  name?: string;
                  email: string;
                  role?: string;
                  departmentCode?: string;
                };
                return {
                  name: obj.name?.trim() || obj.email.trim(),
                  email: obj.email.trim(),
                  role: obj.role as MailRecipientRef["role"],
                  departmentCode: obj.departmentCode,
                };
              }
              return null;
            })
            .filter((item): item is MailRecipientRef => item !== null)
        : o.to_email
          ? [{ name: o.to_email, email: o.to_email }]
          : [];
    const attachments = Array.isArray(p.attachments)
      ? (p.attachments as MailMessage["attachments"])
      : undefined;
    const resolvedFromName =
      typeof p.fromName === "string" && p.fromName.trim()
        ? p.fromName.trim()
        : settings.email.senderName;
    const resolvedFromEmail =
      typeof p.fromEmail === "string" && p.fromEmail.trim()
        ? p.fromEmail.trim()
        : settings.email.senderEmail;
    const rawIso = o.sent_at ?? o.created_at;
    return {
      id: o.id,
      folder,
      fromName: resolvedFromName,
      fromEmail: resolvedFromEmail,
      fromRole: isInbound ? undefined : "Admin",
      to: recipients,
      subject: o.subject,
      body: o.text_body ?? o.html_body ?? "",
      snippet: (o.text_body ?? o.subject).slice(0, 140),
      timestamp: rawIso.slice(0, 16).replace("T", " "),
      isoTimestamp: rawIso,
      read: typeof p.read === "boolean" ? p.read : folder !== "inbox",
      starred: Boolean(p.starred),
      category:
        typeof p.category === "string"
          ? p.category
          : folder === "drafts"
            ? "Draft"
            : isInbound
              ? "Inbound Mail"
              : "Outbox",
      projectCode: typeof p.project_code === "string" ? p.project_code : undefined,
      attachments,
      deliveryMode: statusLower === "sent" || statusLower === "received" ? "smtp" : "server_queue",
      direction: isInbound ? "inbound" : "outbound",
      mailbox:
        typeof p.mailbox === "string" ? p.mailbox : isInbound ? o.to_email : resolvedFromEmail,
      isCatchAll: Boolean(p.isCatchAll),
      platform: typeof p.platform === "string" ? p.platform : undefined,
      backupForwardedTo: typeof p.backupForwardedTo === "string" ? p.backupForwardedTo : undefined,
    };
  });

  const eventRows = eventsRes.data ?? [];
  const publishedEvents = eventRows.filter(
    (e) => e.status === "published" || e.status === "ongoing",
  ).length;
  const eventStats: EventSummaryStats = {
    totalEvents: eventRows.length,
    upcomingEvents: eventRows.filter((e) => e.status === "published").length,
    publishedEvents,
    activeRegistrations: regsCountRes.count ?? 0,
    completedEvents: eventRows.filter((e) => e.status === "completed").length,
    cancelledEvents: eventRows.filter((e) => e.status === "cancelled").length,
    openTasks: 0,
    overdueTasks: 0,
    certificatesIssued: certsCountRes.count ?? 0,
  };

  const ticketRows = ticketsRes.data ?? [];
  const ticketStats: TicketSummaryStats = {
    total: ticketRows.length,
    newCount: ticketRows.filter((t) => t.status === "open").length,
    unassigned: ticketRows.filter((t) => !t.assigned_to).length,
    assigned: ticketRows.filter((t) => t.status === "assigned").length,
    inProgress: ticketRows.filter((t) => t.status === "pending" || t.status === "in_progress")
      .length,
    waitingForStudent: ticketRows.filter((t) => t.status === "waiting_for_student").length,
    resolved: ticketRows.filter((t) => t.status === "resolved").length,
    closed: ticketRows.filter((t) => t.status === "closed").length,
    reopened: ticketRows.filter((t) => t.status === "reopened").length,
    projectReviews: ticketRows.filter(
      (t) => t.category === "Project Submission" || t.category === "project_review",
    ).length,
    studentSupport: ticketRows.filter(
      (t) => t.category !== "Project Submission" && t.category !== "project_review",
    ).length,
    teamRequests: 0,
  };

  const submissionPts = computeProjectSubmissionsLast6Months(visibleProjects);
  const monthlyMetrics = submissionPts.map((pt) => {
    const inMonth = visibleProjects.filter((p) => p.submittedDate.startsWith(pt.monthKey));
    return {
      month: pt.label,
      approved: inMonth.filter((p) => p.status === "Approved").length,
      pending: inMonth.filter((p) => p.status === "Pending" || p.status === "Under Review").length,
      rejected: inMonth.filter((p) => p.status === "Rejected").length,
      registrations: students.filter((s) => s.joinedDate.startsWith(pt.monthKey)).length,
    };
  });

  return {
    ...empty,
    currentUser,
    students,
    departments,
    principals,
    projects: visibleProjects,
    roles: SYSTEM_ROLES,
    settings,
    activities,
    notifications,
    monthlyMetrics,
    emailLogs,
    emailTemplates,
    mailbox,
    auditLogs,
    activeRolePreview: currentUser.role,
    hasCustomPassword: currentUser.hasPassword,
    organizationsCount: orgsCountRes.count ?? 0,
    eventStats,
    ticketStats,
    newApplicationsCount: applicationsRes.count ?? 0,
  };
}
