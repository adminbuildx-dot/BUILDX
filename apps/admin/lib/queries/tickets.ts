import "server-only";

import { canViewTicket, computeTicketPermissionsForUser } from "@/lib/permissions";
import { canViewSupportTicketContactNumber } from "@/lib/privacy";
import { hasSupabaseAdminEnv } from "@/lib/supabase/env";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AuditActorRole,
  TicketActivity,
  TicketAttachment,
  TicketCategory,
  TicketDetailBundle,
  TicketMessage,
  TicketPriority,
  TicketRecord,
  TicketStatus,
  TicketType,
  UserAccount,
} from "@/types/buildx";

async function getTicketReaderClient() {
  if (hasSupabaseAdminEnv()) {
    return createSupabaseAdminClient() as unknown as Awaited<
      ReturnType<typeof createSupabaseServerClient>
    >;
  }
  return createSupabaseServerClient();
}

function sanitizeTicketRowForList(ticket: TicketRecord, user: UserAccount): TicketRecord {
  if (canViewSupportTicketContactNumber(user, ticket)) {
    return ticket;
  }
  return { ...ticket, contactInfo: undefined };
}

function mapDbTicketPriority(priority: string | null | undefined): TicketPriority {
  switch ((priority ?? "").toLowerCase()) {
    case "low":
      return "Low";
    case "high":
      return "High";
    case "urgent":
      return "Urgent";
    default:
      return "Normal";
  }
}

function mapDbTicketStatus(status: string | null | undefined): TicketStatus {
  switch ((status ?? "").toLowerCase()) {
    case "assigned":
      return "Assigned";
    case "in_progress":
    case "in progress":
      return "In Progress";
    case "waiting_for_student":
    case "waiting for student":
      return "Waiting for Student";
    case "resolved":
      return "Resolved";
    case "closed":
      return "Closed";
    case "reopened":
      return "Reopened";
    default:
      return "New";
  }
}

function mapDbTicketCategory(category: string | null | undefined): TicketCategory {
  const normalized = (category ?? "").trim();
  if (normalized.toLowerCase() === "guidance request" || normalized.toLowerCase() === "guidance") {
    return "Guidance Request";
  }
  const portalMap: Record<string, TicketCategory> = {
    // Names the student portal saves
    login_problem: "Login Problems",
    registration_problem: "Registration Problems",
    project_uploading_failure: "Project Upload Failures",
    file_upload_error: "File Upload Errors",
    technical_problem: "Technical Problems",
    profile_problem: "Profile Problems",
    incorrect_project_information: "Incorrect Project Information",
    approval_question: "Approval Questions",
    team_membership_issue: "Team Assistance",
    // Older names
    login_issue: "Login Problems",
    registration_issue: "Registration Problems",
    project_upload: "Project Upload Failures",
    file_upload: "File Upload Errors",
    website_bug: "Website Errors",
    technical_issue: "Technical Problems",
    profile_issue: "Profile Problems",
    project_info: "Incorrect Project Information",
    approval_query: "Approval Questions",
    team_member_add: "Team Member Addition",
    team_member_remove: "Team Member Removal",
    team_info_change: "Team Information Change",
    team_correction: "Team Corrections",
    team_help: "Team Assistance",
  };
  if (portalMap[normalized.toLowerCase()]) {
    return portalMap[normalized.toLowerCase()]!;
  }
  const validCategories: TicketCategory[] = [
    "Project Submission",
    "Project Revision",
    "Login Problems",
    "Registration Problems",
    "Project Upload Failures",
    "File Upload Errors",
    "Website Errors",
    "Technical Problems",
    "Profile Problems",
    "Incorrect Project Information",
    "Approval Questions",
    "Team Member Addition",
    "Team Member Removal",
    "Team Information Change",
    "Team Corrections",
    "Team Assistance",
  ];
  const exact = validCategories.find((c) => c.toLowerCase() === normalized.toLowerCase());
  return exact ?? "Other";
}

function inferTicketType(category: TicketCategory): TicketType {
  if (
    category === "Project Submission" ||
    category === "Project Revision" ||
    category === "Incorrect Project Information" ||
    category === "Approval Questions"
  ) {
    return "Project Review";
  }
  if (category.startsWith("Team ")) {
    return "Team Request";
  }
  return "Student Support";
}

function mapRoleToActorLabel(role: string | null | undefined): AuditActorRole {
  switch ((role ?? "").toLowerCase()) {
    case "super_admin":
      return "Super Admin";
    case "admin":
    case "buildx_admin":
      return "Admin";
    case "principal":
      return "Principal";
    case "hod":
      return "HOD";
    case "organization_lead":
    case "club_lead":
      return "Organization Lead";
    case "domain_lead":
      return "Domain Lead";
    default:
      return "Student";
  }
}

export const TICKET_EXTENSIONS_KEY = "ticket_extensions";

export interface TicketExtensionMeta {
  ticketType?: TicketType;
  source?: TicketRecord["source"];
  requesterName?: string;
  requesterEmail?: string;
  requesterRole?: TicketRecord["requesterRole"];
  studentId?: string;
  departmentCode?: string;
  contactInfo?: string;
  projectId?: string;
  teamDetails?: TicketRecord["teamDetails"];
  internalNotes?: TicketMessage[];
}

export async function readTicketExtensions(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<Record<string, TicketExtensionMeta>> {
  const { data } = await supabase
    .from("buildx_platform_settings")
    .select("setting_value")
    .eq("setting_key", TICKET_EXTENSIONS_KEY)
    .maybeSingle();
  return data?.setting_value &&
    typeof data.setting_value === "object" &&
    !Array.isArray(data.setting_value)
    ? (data.setting_value as Record<string, TicketExtensionMeta>)
    : {};
}

interface TicketLookupMaps {
  profileById: Map<
    string,
    {
      id: string;
      full_name: string | null;
      email?: string | null;
      phone?: string | null;
      department_code?: string | null;
      roll_number: string | null;
      phone_number: string | null;
      student_registry_id: string | null;
    }
  >;
  portalTicketById?: Map<
    string,
    {
      department_code?: string | null;
      contact_number?: string | null;
      project_id?: string | null;
      support_channel?: string | null;
    }
  >;
  guidanceById?: Map<
    string,
    {
      department_code?: string | null;
      contact_phone?: string | null;
      project_id?: string | null;
    }
  >;
  regById: Map<string, { id: string; college_email: string; department_id: string | null }>;
  deptById: Map<string, string>;
  roleByUserId: Map<string, string>;
  extByTicketId?: Record<string, TicketExtensionMeta>;
}

function mapSupportTicketRow(
  row: {
    id: string;
    ticket_number: string;
    subject: string;
    description: string;
    category: string | null;
    priority: string;
    status: string;
    submitted_by: string;
    assigned_to: string | null;
    created_at: string;
    updated_at: string;
  },
  maps: TicketLookupMaps,
): TicketRecord {
  const requester = maps.profileById.get(row.submitted_by);
  const requesterReg = requester?.student_registry_id
    ? maps.regById.get(requester.student_registry_id)
    : undefined;
  const assignee = row.assigned_to ? maps.profileById.get(row.assigned_to) : undefined;
  const assigneeReg = assignee?.student_registry_id
    ? maps.regById.get(assignee.student_registry_id)
    : undefined;
  const isGuidanceRow =
    (row.category ?? "").toLowerCase().includes("guidance") ||
    row.ticket_number.startsWith("BX-GUD-") ||
    maps.guidanceById?.has(row.id);
  const portalMeta = maps.portalTicketById?.get(row.id);
  const guidanceMeta = maps.guidanceById?.get(row.id);
  const category = isGuidanceRow ? "Guidance Request" : mapDbTicketCategory(row.category);
  const ext = maps.extByTicketId?.[row.id];

  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    title: row.subject,
    description: row.description,
    category,
    ticketType: ext?.ticketType ?? (isGuidanceRow ? "Student Support" : inferTicketType(category)),
    source: ext?.source ?? "Student Portal",
    status: mapDbTicketStatus(row.status),
    priority: mapDbTicketPriority(row.priority),
    requesterId: row.submitted_by,
    requesterName: ext?.requesterName || requester?.full_name || "BuildX User",
    requesterEmail:
      ext?.requesterEmail ||
      (requester?.email && requester.email.trim()) ||
      requesterReg?.college_email ||
      `${(requester?.roll_number || row.submitted_by).toLowerCase()}@svce.ac.in`,
    requesterRole:
      ext?.requesterRole ?? mapRoleToActorLabel(maps.roleByUserId.get(row.submitted_by)),
    studentId: ext?.studentId || requester?.roll_number || undefined,
    departmentCode:
      ext?.departmentCode ||
      portalMeta?.department_code ||
      guidanceMeta?.department_code ||
      requester?.department_code ||
      (requesterReg?.department_id && maps.deptById.get(requesterReg.department_id)) ||
      undefined,
    contactInfo:
      ext?.contactInfo ||
      portalMeta?.contact_number ||
      guidanceMeta?.contact_phone ||
      requester?.phone ||
      requester?.phone_number ||
      undefined,
    projectId: ext?.projectId || portalMeta?.project_id || guidanceMeta?.project_id || undefined,
    teamDetails: ext?.teamDetails,
    projectRevisionCount: 0,
    assignedAdminId: row.assigned_to ?? undefined,
    assignedAdminName: assignee?.full_name ?? undefined,
    assignedAdminEmail:
      (assignee?.email && assignee.email.trim()) || assigneeReg?.college_email || undefined,
    escalated: mapDbTicketPriority(row.priority) === "Urgent",
    createdById: row.submitted_by,
    createdByName: requester?.full_name ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTicketsFromSupabase(user: UserAccount): Promise<TicketRecord[]> {
  const supabase = await getTicketReaderClient();
  const rawClient = supabase as unknown as SupabaseClient;
  const [
    ticketsRes,
    profilesRes,
    regRes,
    deptsRes,
    rolesRes,
    extByTicketId,
    portalTicketsRes,
    guidanceRes,
  ] = await Promise.all([
    supabase.from("buildx_support_tickets").select("*").order("updated_at", { ascending: false }),
    rawClient
      .from("profiles")
      .select(
        "id, full_name, email, phone, department_code, roll_number, phone_number, student_registry_id",
      ),
    supabase.from("student_registry").select("id, college_email, department_id"),
    supabase.from("departments").select("id, department_code"),
    supabase.from("user_roles").select("user_id, role"),
    readTicketExtensions(supabase),
    rawClient
      .from("support_tickets")
      .select("id, department_code, contact_number, project_id, support_channel")
      .then(
        (r) => r,
        () => ({ data: [] }),
      ),
    rawClient
      .from("guidance_requests")
      .select("id, department_code, contact_phone, project_id")
      .then(
        (r) => r,
        () => ({ data: [] }),
      ),
  ]);

  const maps: TicketLookupMaps = {
    profileById: new Map(
      (
        (profilesRes.data ?? []) as Array<{
          id: string;
          full_name: string | null;
          email?: string | null;
          phone?: string | null;
          department_code?: string | null;
          roll_number: string | null;
          phone_number: string | null;
          student_registry_id: string | null;
        }>
      ).map((p) => [p.id, p]),
    ),
    portalTicketById: new Map(
      (
        (portalTicketsRes.data ?? []) as Array<{
          id: string;
          department_code?: string | null;
          contact_number?: string | null;
          project_id?: string | null;
          support_channel?: string | null;
        }>
      ).map((pt) => [pt.id, pt]),
    ),
    guidanceById: new Map(
      (
        (guidanceRes.data ?? []) as Array<{
          id: string;
          department_code?: string | null;
          contact_phone?: string | null;
          project_id?: string | null;
        }>
      ).map((gr) => [gr.id, gr]),
    ),
    regById: new Map((regRes.data ?? []).map((r) => [r.id, r])),
    deptById: new Map((deptsRes.data ?? []).map((d) => [d.id, d.department_code])),
    roleByUserId: new Map((rolesRes.data ?? []).map((r) => [r.user_id, r.role])),
    extByTicketId,
  };

  return (ticketsRes.data ?? [])
    .map((row) => mapSupportTicketRow(row, maps))
    .filter((ticket) => canViewTicket(user, ticket))
    .map((ticket) => sanitizeTicketRowForList(ticket, user));
}

export async function getTicketDetailFromSupabase(
  ticketId: string,
  user: UserAccount,
): Promise<TicketDetailBundle | null> {
  const supabase = await getTicketReaderClient();
  const rawClient = supabase as unknown as SupabaseClient;

  const [
    ticketRes,
    msgsRes,
    auditRes,
    profilesRes,
    regRes,
    deptsRes,
    rolesRes,
    extByTicketId,
    portalTicketRes,
    guidanceRes,
    portalAttsRes,
  ] = await Promise.all([
    supabase.from("buildx_support_tickets").select("*").eq("id", ticketId).maybeSingle(),
    supabase
      .from("buildx_support_messages")
      .select("*")
      .eq("ticket_id", ticketId)
      .order("created_at"),
    supabase
      .from("buildx_audit_logs")
      .select("*")
      .eq("entity_table", "buildx_support_tickets")
      .eq("entity_id", ticketId)
      .order("created_at", { ascending: false }),
    rawClient
      .from("profiles")
      .select(
        "id, full_name, email, phone, department_code, roll_number, phone_number, student_registry_id",
      ),
    supabase.from("student_registry").select("id, college_email, department_id"),
    supabase.from("departments").select("id, department_code"),
    supabase.from("user_roles").select("user_id, role"),
    readTicketExtensions(supabase),
    rawClient
      .from("support_tickets")
      .select("id, department_code, contact_number, project_id, support_channel")
      .eq("id", ticketId)
      .maybeSingle()
      .then(
        (r) => r,
        () => ({ data: null }),
      ),
    rawClient
      .from("guidance_requests")
      .select("id, department_code, contact_phone, project_id")
      .eq("id", ticketId)
      .maybeSingle()
      .then(
        (r) => r,
        () => ({ data: null }),
      ),
    rawClient
      .from("ticket_attachments")
      .select("id, file_name, mime_type, size_bytes, storage_key, uploaded_by, created_at")
      .eq("ticket_id", ticketId)
      .then(
        (r) => r,
        () => ({ data: [] }),
      ),
  ]);

  if (!ticketRes.data) return null;

  const maps: TicketLookupMaps = {
    profileById: new Map(
      (
        (profilesRes.data ?? []) as Array<{
          id: string;
          full_name: string | null;
          email?: string | null;
          phone?: string | null;
          department_code?: string | null;
          roll_number: string | null;
          phone_number: string | null;
          student_registry_id: string | null;
        }>
      ).map((p) => [p.id, p]),
    ),
    portalTicketById: portalTicketRes.data
      ? new Map([
          [
            ticketId,
            portalTicketRes.data as {
              department_code?: string | null;
              contact_number?: string | null;
              project_id?: string | null;
              support_channel?: string | null;
            },
          ],
        ])
      : undefined,
    guidanceById: guidanceRes.data
      ? new Map([
          [
            ticketId,
            guidanceRes.data as {
              department_code?: string | null;
              contact_phone?: string | null;
              project_id?: string | null;
            },
          ],
        ])
      : undefined,
    regById: new Map((regRes.data ?? []).map((r) => [r.id, r])),
    deptById: new Map((deptsRes.data ?? []).map((d) => [d.id, d.department_code])),
    roleByUserId: new Map((rolesRes.data ?? []).map((r) => [r.user_id, r.role])),
    extByTicketId,
  };

  const ticket = mapSupportTicketRow(ticketRes.data, maps);
  if (!canViewTicket(user, ticket)) return null;

  const publicMessages: TicketMessage[] = (msgsRes.data ?? []).map((m) => {
    const sender = maps.profileById.get(m.sender_id);
    return {
      id: m.id,
      ticketId: m.ticket_id,
      authorId: m.sender_id,
      authorName: sender?.full_name || "BuildX User",
      authorRole: mapRoleToActorLabel(maps.roleByUserId.get(m.sender_id)),
      visibility: "public",
      messageType: "reply",
      body: m.message,
      createdAt: m.created_at,
    };
  });
  const internalMessages: TicketMessage[] = Array.isArray(extByTicketId?.[ticketId]?.internalNotes)
    ? extByTicketId[ticketId]!.internalNotes!
    : [];
  const messages = [...publicMessages, ...internalMessages].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );

  const attachments: TicketAttachment[] = (
    (portalAttsRes.data ?? []) as Array<{
      id: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
      storage_key: string;
      uploaded_by: string;
      created_at: string;
    }>
  ).map((att) => {
    const uploader = maps.profileById.get(att.uploaded_by);
    return {
      id: att.id,
      ticketId,
      fileName: att.file_name,
      mimeType: att.mime_type,
      sizeBytes: att.size_bytes,
      visibility: "public",
      uploadedById: att.uploaded_by,
      uploadedByName: uploader?.full_name ?? "Student",
      uploadedByRole: mapRoleToActorLabel(maps.roleByUserId.get(att.uploaded_by)),
      createdAt: att.created_at,
    };
  });

  const activities: TicketActivity[] = (auditRes.data ?? []).map((a) => {
    const actor = a.actor_id ? maps.profileById.get(a.actor_id) : undefined;
    const metadata =
      a.metadata && typeof a.metadata === "object" ? (a.metadata as Record<string, unknown>) : {};
    return {
      id: a.id,
      ticketId,
      actorId: a.actor_id ?? undefined,
      actorName: actor?.full_name || "BuildX Admin",
      actorRole: mapRoleToActorLabel(a.actor_id ? maps.roleByUserId.get(a.actor_id) : undefined),
      action: a.action,
      previousValue:
        typeof metadata.previousValue === "string" ? metadata.previousValue : undefined,
      newValue: typeof metadata.newValue === "string" ? metadata.newValue : undefined,
      reasonOrNote: typeof metadata.reasonOrNote === "string" ? metadata.reasonOrNote : undefined,
      createdAt: a.created_at,
    };
  });

  return {
    ticket: sanitizeTicketRowForList(ticket, user),
    messages,
    attachments,
    activities,
    assignmentHistory: [],
    emailDeliveries: [],
    permissions: computeTicketPermissionsForUser(user, ticket),
  };
}
