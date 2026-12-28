import { eventTicketCode } from "@/lib/event-registration";
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  Organization,
  OrganizationCategory,
  OrganizationEvent,
  OrganizationTeamMember,
} from "@/lib/types";
import { slugify } from "@/lib/utils";

function mapPortalOrganizationCategory(rawType: string | null | undefined): OrganizationCategory {
  const val = (rawType ?? "").trim().toLowerCase();
  if (
    val === "technical" ||
    val.includes("tech") ||
    val.includes("club") ||
    val.includes("chapter") ||
    val.includes("guild") ||
    val.includes("coding") ||
    val.includes("developer")
  ) {
    return "Technical";
  }
  if (val.includes("cultur") || val.includes("music") || val.includes("dance")) {
    return "Cultural";
  }
  if (val.includes("sport") || val.includes("athlet")) {
    return "Sports";
  }
  if (val.includes("entrepren") || val.includes("startup") || val.includes("e-cell")) {
    return "Entrepreneurship";
  }
  if (
    val.includes("social") ||
    val.includes("service") ||
    val.includes("nss") ||
    val.includes("ncc")
  ) {
    return "Social Service";
  }
  if (
    val.includes("art") ||
    val.includes("photo") ||
    val.includes("media") ||
    val.includes("design")
  ) {
    return "Arts and Photography";
  }
  return "Others";
}

/** Stored timestamps are UTC; campus dates and times are shown in IST (UTC+5:30). */
function istDigits(iso: string): string {
  return new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString();
}

interface AdminOrgExtensionsStore {
  meta?: Record<
    string,
    {
      tagline?: string;
      departmentScope?: string;
      facultyAdvisor?: string;
      contactEmail?: string;
      contactPhone?: string;
      location?: string;
      foundedYear?: number;
      bannerUrl?: string;
    }
  >;
  domains?: Record<
    string,
    Array<{
      id: string;
      name: string;
      description?: string;
      status?: string;
      leadMemberId?: string;
      leadName?: string;
    }>
  >;
  membersMeta?: Record<
    string,
    {
      leadershipRole?: string;
      roleTitle?: string;
      designation?: string;
      domainId?: string;
      linkedinUrl?: string;
      academicYear?: number;
    }
  >;
}

function mapAdminLeadershipRoleToPortalRole(
  leadershipRole: string | undefined,
  position: string | null | undefined,
): OrganizationTeamMember["role"] {
  const combined = `${leadershipRole ?? ""} ${position ?? ""}`.toLowerCase();
  if (
    combined.includes("main lead") ||
    combined.includes("co-lead") ||
    combined.includes("colead") ||
    combined.includes("president")
  ) {
    return "lead";
  }
  if (combined.includes("domain")) {
    return "domain_lead";
  }
  if (combined.includes("tech") || combined.includes("support")) {
    return "tech_support";
  }
  return "member";
}

function mapBuildxEventStatus(
  status: string | null | undefined,
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
): OrganizationEvent["status"] {
  const s = (status ?? "").toLowerCase();
  if (s === "completed") return "completed";
  if (s === "ongoing") return "ongoing";
  const now = Date.now();
  const startMs = startsAt ? Date.parse(startsAt) : NaN;
  const endMs = endsAt ? Date.parse(endsAt) : NaN;
  if (!Number.isNaN(endMs) && endMs < now) return "completed";
  if (!Number.isNaN(startMs) && startMs <= now && (Number.isNaN(endMs) || endMs >= now)) {
    return "ongoing";
  }
  return "upcoming";
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        source: "error",
        organizations: [],
        events: [],
        error: "Supabase environment variables are not configured in .env.local.",
      },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      {
        source: "error",
        organizations: [],
        events: [],
        error: "Supabase client could not be initialized.",
      },
      { status: 503 },
    );
  }

  const dbClient = createAdminSupabaseClient() ?? supabase;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [
    legacyOrgsRes,
    legacyEventsRes,
    adminOrgsRes,
    adminMembersRes,
    adminEventsRes,
    orgExtRes,
    departmentsRes,
    legacyRegsRes,
    adminRegsRes,
  ] = await Promise.all([
    dbClient
      .from("organizations")
      .select("*, organization_members(*)")
      .eq("status", "approved")
      .order("created_at", { ascending: false }),
    dbClient.from("organization_events").select("*").order("event_date", { ascending: true }),
    dbClient
      .from("buildx_organizations")
      .select("id, slug, name, organization_type, description, status, created_at")
      .in("status", ["active", "recruiting", "approved"])
      .order("created_at", { ascending: false }),
    dbClient
      .from("buildx_organization_members")
      .select("id, organization_id, student_id, position, membership_status, joined_at")
      .neq("membership_status", "removed"),
    dbClient
      .from("buildx_events")
      .select(
        "id, organizer_id, title, description, cover_image_path, starts_at, ends_at, venue, meeting_url, status",
      )
      .not("organizer_id", "is", null)
      .in("status", ["published", "ongoing", "completed"])
      .order("starts_at", { ascending: true }),
    dbClient
      .from("buildx_platform_settings")
      .select("setting_value")
      .eq("setting_key", "organization_extensions")
      .maybeSingle(),
    dbClient.from("departments").select("id, code, department_code, name, department_name"),
    user
      ? supabase
          .from("organization_event_registrations")
          .select("event_id, ticket_code")
          .eq("user_id", user.id)
      : Promise.resolve({ data: [], error: null }),
    user
      ? dbClient
          .from("buildx_event_registrations")
          .select("id, event_id, registration_status")
          .eq("student_id", user.id)
          .neq("registration_status", "cancelled")
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (legacyOrgsRes.error && adminOrgsRes.error) {
    return NextResponse.json(
      {
        source: "error",
        organizations: [],
        events: [],
        error:
          adminOrgsRes.error?.message ??
          legacyOrgsRes.error?.message ??
          "Unable to load organizations from Supabase.",
      },
      { status: 500 },
    );
  }

  const registrationByEvent = new Map<string, { status: "registered"; ticketCode: string }>();
  for (const reg of legacyRegsRes.data ?? []) {
    registrationByEvent.set(reg.event_id as string, {
      status: "registered",
      ticketCode: reg.ticket_code as string,
    });
  }
  for (const reg of adminRegsRes.data ?? []) {
    const evId = reg.event_id as string;
    if (!registrationByEvent.has(evId)) {
      registrationByEvent.set(evId, {
        status: "registered",
        ticketCode: eventTicketCode(String(reg.id)),
      });
    }
  }

  const departmentNames = new Map<string, string>();
  for (const dept of departmentsRes.data ?? []) {
    const code = (
      (dept.code as string | null) ||
      (dept.department_code as string | null) ||
      ""
    ).trim();
    const name = (
      (dept.name as string | null) ||
      (dept.department_name as string | null) ||
      code
    ).trim();
    if (code) departmentNames.set(code, name);
  }

  const extStore: AdminOrgExtensionsStore =
    orgExtRes.data?.setting_value &&
    typeof orgExtRes.data.setting_value === "object" &&
    !Array.isArray(orgExtRes.data.setting_value)
      ? (orgExtRes.data.setting_value as AdminOrgExtensionsStore)
      : {};
  const extMetaByOrg = extStore.meta ?? {};
  const extDomainsByOrg = extStore.domains ?? {};
  const extMembersMeta = extStore.membersMeta ?? {};

  // Hydrate all member profiles referenced by either legacy organization_members (by email)
  // or buildx_organization_members (by student_id)
  const legacyEmails = [
    ...new Set(
      (legacyOrgsRes.data ?? []).flatMap((row) =>
        Array.isArray(row.organization_members)
          ? row.organization_members
              .map((m: { email?: string }) => m.email?.trim().toLowerCase())
              .filter((e: string | undefined): e is string => Boolean(e))
          : [],
      ),
    ),
  ];
  const adminStudentIds = [
    ...new Set(
      (adminMembersRes.data ?? [])
        .map((m) => m.student_id as string | undefined)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [profilesByEmailRes, profilesByIdRes] = await Promise.all([
    legacyEmails.length > 0
      ? dbClient
          .from("profiles")
          .select("id, full_name, email, username, department_code, study_year, avatar_url")
          .in("email", legacyEmails)
      : Promise.resolve({ data: [], error: null }),
    adminStudentIds.length > 0
      ? dbClient
          .from("profiles")
          .select("id, full_name, email, username, department_code, study_year, avatar_url")
          .in("id", adminStudentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const profilesByEmail = new Map(
    (profilesByEmailRes.data ?? [])
      .filter((p) => Boolean(p.email))
      .map((p) => [String(p.email).toLowerCase(), p]),
  );
  const profilesById = new Map((profilesByIdRes.data ?? []).map((p) => [p.id as string, p]));

  // Build organizations map keyed by normalized slug so Admin-managed data enriches/overrides cleanly
  const orgBySlug = new Map<string, Organization>();
  const slugToCanonicalOrgId = new Map<string, string>();

  // 1. First load Admin buildx_organizations (authoritative live Admin Console source)
  for (const aorg of adminOrgsRes.data ?? []) {
    const orgId = aorg.id as string;
    const rawSlug = (
      (aorg.slug as string | null) ||
      slugify(aorg.name as string) ||
      orgId
    ).toLowerCase();
    const meta = extMetaByOrg[orgId] ?? {};
    const orgDomains = (extDomainsByOrg[orgId] ?? []).filter(
      (d) => (d.status ?? "Active") !== "Inactive",
    );
    const domainNameById = new Map(orgDomains.map((d) => [d.id, d.name]));

    const rawOrgMembers = (adminMembersRes.data ?? []).filter(
      (m) =>
        m.organization_id === orgId &&
        String(m.membership_status ?? "active").toLowerCase() !== "inactive",
    );

    const teamMembers: OrganizationTeamMember[] = rawOrgMembers
      .map((m) => {
        const mId = m.id as string;
        const mMeta = extMembersMeta[mId] ?? {};
        const prof = profilesById.get(m.student_id as string);
        const portalRole = mapAdminLeadershipRoleToPortalRole(
          mMeta.leadershipRole,
          m.position as string | null,
        );
        const domainLabel = mMeta.domainId ? domainNameById.get(mMeta.domainId) : undefined;
        const baseTitle =
          mMeta.designation ||
          mMeta.roleTitle ||
          mMeta.leadershipRole ||
          (m.position as string | null) ||
          "Executive Member";
        const roleTitle =
          domainLabel && !baseTitle.toLowerCase().includes(domainLabel.toLowerCase())
            ? `${baseTitle} (${domainLabel})`
            : baseTitle;
        const deptCode = (prof?.department_code as string | null) ?? null;

        return {
          id: mId,
          name: ((prof?.full_name as string | null) ?? "BuildX Member").trim(),
          role: portalRole,
          roleTitle,
          profileId: prof?.id as string | undefined,
          profileHandle: (prof?.username as string | null) ?? undefined,
          avatarUrl: (prof?.avatar_url as string | null) ?? null,
          branchName: deptCode ? (departmentNames.get(deptCode) ?? deptCode) : undefined,
          studyYear: mMeta.academicYear ?? (prof?.study_year as number | null) ?? undefined,
        };
      })
      .sort((a, b) => {
        const rank = { lead: 0, domain_lead: 1, tech_support: 2, member: 3 };
        return rank[a.role] - rank[b.role];
      });

    const mainLead = teamMembers.find((m) => m.role === "lead");
    const headName = mainLead?.name || meta.facultyAdvisor || "Organization Lead";

    const orgRecord: Organization = {
      id: orgId,
      name: aorg.name as string,
      slug: rawSlug,
      logo: "",
      coverImage: meta.bannerUrl || "",
      category: mapPortalOrganizationCategory(aorg.organization_type as string | null),
      shortDescription: meta.tagline || ((aorg.description as string | null) ?? "").slice(0, 160),
      description: (aorg.description as string | null) ?? "",
      objectives:
        orgDomains.length > 0
          ? orgDomains.map((d) => (d.description ? `${d.name}: ${d.description}` : d.name))
          : meta.departmentScope
            ? [`Open to ${meta.departmentScope}`]
            : [],
      activities: orgDomains.map((d) => d.name),
      head: {
        name: headName,
      },
      contactEmail: meta.contactEmail ?? null,
      teamMembers,
      memberCount: teamMembers.length,
      status: "approved",
      createdAt: aorg.created_at as string,
    };

    orgBySlug.set(rawSlug, orgRecord);
    slugToCanonicalOrgId.set(rawSlug, orgId);
  }

  // 2. Merge legacy portal organizations (preserving rich static logos/objectives when not overridden,
  //    or combining members if an Admin chapter shares the same name/slug)
  const legacyOrgIdRemap = new Map<string, string>();
  for (const row of legacyOrgsRes.data ?? []) {
    const legacySlug = String(row.slug || slugify(row.name)).toLowerCase();
    const isGdgAlias =
      legacySlug === "google-developer-groups-on-campus" &&
      (orgBySlug.has("gdg") || orgBySlug.has("gdg-svce"));
    const matchedAdminSlug = orgBySlug.has(legacySlug)
      ? legacySlug
      : isGdgAlias
        ? orgBySlug.has("gdg")
          ? "gdg"
          : "gdg-svce"
        : null;

    const legacyMembers: OrganizationTeamMember[] = Array.isArray(row.organization_members)
      ? [...row.organization_members]
          .sort(
            (a: { display_order?: number }, b: { display_order?: number }) =>
              (a.display_order ?? 0) - (b.display_order ?? 0),
          )
          .map(
            (m: {
              id: string;
              name: string;
              role: OrganizationTeamMember["role"];
              role_title: string;
              email: string;
              branch_code?: string | null;
              study_year?: number | null;
            }) => {
              const profile = profilesByEmail.get(m.email.trim().toLowerCase());
              const departmentCode =
                (profile?.department_code as string | null) ?? m.branch_code ?? null;
              return {
                id: m.id,
                name: m.name,
                role: m.role,
                roleTitle: m.role_title,
                profileId: profile?.id as string | undefined,
                profileHandle: (profile?.username as string | null) ?? undefined,
                avatarUrl: (profile?.avatar_url as string | null) ?? null,
                branchName: departmentCode
                  ? (departmentNames.get(departmentCode) ?? departmentCode)
                  : undefined,
                studyYear: (profile?.study_year as number | null) ?? m.study_year ?? undefined,
              };
            },
          )
      : [];

    if (matchedAdminSlug) {
      const adminOrg = orgBySlug.get(matchedAdminSlug)!;
      legacyOrgIdRemap.set(row.id as string, adminOrg.id);
      const mergedMembers = adminOrg.teamMembers.length > 0 ? adminOrg.teamMembers : legacyMembers;
      orgBySlug.set(matchedAdminSlug, {
        ...adminOrg,
        logo: adminOrg.logo || (row.logo as string) || "",
        coverImage: adminOrg.coverImage || (row.cover_image as string) || "",
        objectives:
          adminOrg.objectives.length > 0
            ? adminOrg.objectives
            : Array.isArray(row.objectives)
              ? row.objectives
              : [],
        activities:
          adminOrg.activities.length > 0
            ? adminOrg.activities
            : Array.isArray(row.activities)
              ? row.activities
              : [],
        teamMembers: mergedMembers,
        memberCount: Math.max(mergedMembers.length, Number(row.member_count ?? 0)),
      });
      continue;
    }

    orgBySlug.set(legacySlug, {
      id: row.id as string,
      name: row.name as string,
      slug: row.slug as string,
      logo: (row.logo as string) ?? "",
      coverImage: (row.cover_image as string) ?? "",
      category: mapPortalOrganizationCategory(row.category as string | null),
      shortDescription: (row.short_description as string) ?? "",
      description: (row.description as string) ?? "",
      objectives: Array.isArray(row.objectives) ? row.objectives : [],
      activities: Array.isArray(row.activities) ? row.activities : [],
      head: {
        name: (row.head_name as string) || "Organization Lead",
      },
      teamMembers: legacyMembers,
      memberCount: Math.max(legacyMembers.length, Number(row.member_count ?? 0)),
      status: row.status,
      createdAt: row.created_at as string,
    });
    slugToCanonicalOrgId.set(legacySlug, row.id as string);
  }

  const organizations = [...orgBySlug.values()].sort((a, b) => {
    const aGdg =
      a.id === "org-gdg" || a.slug === "gdg" || a.slug === "google-developer-groups-on-campus";
    const bGdg =
      b.id === "org-gdg" || b.slug === "gdg" || b.slug === "google-developer-groups-on-campus";
    if (aGdg !== bGdg) return aGdg ? -1 : 1;
    return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  });

  const validOrgIds = new Set(organizations.map((o) => o.id));
  const events: OrganizationEvent[] = [];
  const seenEventIds = new Set<string>();

  // 3. Hydrate Admin buildx_events linked via organizer_id
  for (const aev of adminEventsRes.data ?? []) {
    const evId = aev.id as string;
    const orgId = aev.organizer_id as string | null;
    if (!orgId || !validOrgIds.has(orgId) || seenEventIds.has(evId)) continue;
    seenEventIds.add(evId);
    const startsIso = (aev.starts_at as string | null) ?? new Date().toISOString();
    events.push({
      id: evId,
      organizationId: orgId,
      title: aev.title as string,
      description: (aev.description as string | null) ?? "",
      image: (aev.cover_image_path as string | null) ?? null,
      date: istDigits(startsIso).slice(0, 10),
      time: istDigits(startsIso).slice(11, 16),
      venue: (aev.venue as string | null) || (aev.meeting_url as string | null) || "SVCE Campus",
      status: mapBuildxEventStatus(
        aev.status as string | null,
        aev.starts_at as string | null,
        aev.ends_at as string | null,
      ),
      myRegistration: registrationByEvent.get(evId) ?? null,
    });
  }

  // 4. Hydrate legacy organization_events (remapping organizationId if merged with an Admin org)
  for (const ev of legacyEventsRes.data ?? []) {
    const evId = ev.id as string;
    if (seenEventIds.has(evId)) continue;
    seenEventIds.add(evId);
    const mappedOrgId =
      legacyOrgIdRemap.get(ev.organization_id as string) ?? (ev.organization_id as string);
    if (!validOrgIds.has(mappedOrgId)) continue;
    events.push({
      id: evId,
      organizationId: mappedOrgId,
      title: ev.title as string,
      description: (ev.description as string | null) ?? "",
      image: (ev.image as string | null) ?? null,
      date: ev.event_date as string,
      time: (ev.event_time as string | null) ?? "",
      venue: (ev.venue as string | null) ?? "SVCE Campus",
      status: ev.status as OrganizationEvent["status"],
      myRegistration: registrationByEvent.get(evId) ?? null,
    });
  }

  return NextResponse.json({
    source: "supabase",
    organizations,
    events,
    organizationEventRegistrationAvailable: true,
  });
}
