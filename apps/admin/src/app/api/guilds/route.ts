import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { guardMutation, requireAuth, requireStaffAuth } from "@/lib/api-guard";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const GUILD_DOMAINS: Array<{ slug: string; name: string }> = [
  { slug: "ai-ml", name: "AI & Machine Learning" },
  { slug: "web-cloud", name: "Web & Cloud Engineering" },
  { slug: "iot-robotics", name: "IoT & Robotics" },
  { slug: "cybersecurity", name: "Cybersecurity & Systems" },
  { slug: "mobile-app", name: "Mobile & Cross-Platform" },
  { slug: "data-science", name: "Data Science & Analytics" },
  { slug: "blockchain-web3", name: "Blockchain & Web3" },
  { slug: "design-product", name: "UI/UX & Product Engineering" },
];

interface GuildPostRow {
  id: string;
  author_id: string;
  [key: string]: unknown;
}

interface ProfileSummaryRow {
  id: string;
  full_name: string | null;
  roll_number: string | null;
  email?: string | null;
  department_code?: string | null;
}

async function getAdminClient() {
  return (createSupabaseAdminClient() ??
    (await createSupabaseServerClient())) as unknown as SupabaseClient;
}

export async function GET(req: NextRequest) {
  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const supabase = await getAdminClient();
  const { data: posts, error } = await supabase
    .from("guild_posts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { posts: [], domains: GUILD_DOMAINS, error: error.message },
      { status: 200 },
    );
  }

  const typedPosts = (posts ?? []) as GuildPostRow[];
  const authorIds = [...new Set(typedPosts.map((p) => p.author_id).filter(Boolean))];
  const { data: profiles } =
    authorIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name, roll_number, email, department_code")
          .in("id", authorIds)
      : { data: [] };

  const profileMap = new Map(((profiles ?? []) as ProfileSummaryRow[]).map((p) => [p.id, p]));

  const enriched = typedPosts.map((p) => {
    const author = profileMap.get(p.author_id);
    return {
      ...p,
      author_name: author?.full_name ?? "BuildX Builder",
      author_roll_number: author?.roll_number ?? "",
      author_email: author?.email ?? "",
    };
  });

  return NextResponse.json({ posts: enriched, domains: GUILD_DOMAINS });
}

export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      domainSlug?: string;
      domainName?: string;
      departmentCode?: string;
      teamName?: string;
      projectTitle?: string;
      subject?: string;
      problemStatement?: string;
      abstract?: string;
      contactPhone?: string;
      repoUrl?: string;
      leadEmail?: string;
      invitedMembers?: Array<{ id?: string; name?: string; email?: string; rollNumber?: string }>;
      autoVerify?: boolean;
    };

    const teamName = (body.teamName ?? "").trim();
    const projectTitle = (body.projectTitle ?? "").trim();
    const abstractText = (body.abstract ?? "").trim();
    if (teamName.length < 2 || projectTitle.length < 2 || abstractText.length < 10) {
      return NextResponse.json(
        { error: "Team name, project title, and abstract (min 10 characters) are required." },
        { status: 400 },
      );
    }

    const domainSlug = (body.domainSlug ?? "ai-ml").trim();
    const matchedDomain = GUILD_DOMAINS.find((d) => d.slug === domainSlug);
    const domainName = (body.domainName ?? matchedDomain?.name ?? "Engineering Guild").trim();
    const departmentCode = (body.departmentCode ?? "CSE").trim().toUpperCase();

    const supabase = await getAdminClient();
    let authorId = auth.user.id;
    let resolvedPhone = (body.contactPhone ?? auth.user.phone ?? "+91 9876543210").trim();

    if (body.leadEmail?.trim()) {
      const targetEmail = body.leadEmail.trim().toLowerCase();
      const { data: leadProfile } = await supabase
        .from("profiles")
        .select("id, phone, phone_number")
        .ilike("email", targetEmail)
        .limit(1)
        .maybeSingle();
      if (leadProfile?.id) {
        authorId = leadProfile.id as string;
        resolvedPhone = (
          body.contactPhone?.trim() ||
          (leadProfile.phone as string | null) ||
          (leadProfile.phone_number as string | null) ||
          resolvedPhone
        ).trim();
      }
    }

    const autoVerify = body.autoVerify !== false;
    const nowIso = new Date().toISOString();
    const subject = body.subject?.trim() || `${domainName} Guild — ${projectTitle}`;
    const problemStatement = body.problemStatement?.trim() || abstractText;

    const { data: created, error } = await supabase
      .from("guild_posts")
      .insert({
        domain_slug: domainSlug,
        domain_name: domainName,
        author_id: authorId,
        department_code: departmentCode,
        team_name: teamName,
        contact_phone: resolvedPhone || "+91 9876543210",
        project_title: projectTitle,
        subject,
        problem_statement: problemStatement,
        abstract: abstractText,
        repo_url: body.repoUrl?.trim() || null,
        invited_members: Array.isArray(body.invitedMembers) ? body.invitedMembers : [],
        status: autoVerify ? "verified" : "pending_verification",
        verified_at: autoVerify ? nowIso : null,
        admin_note: autoVerify ? `Created & verified by ${auth.user.name}` : null,
      })
      .select("*")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to create guild team." },
        { status: 400 },
      );
    }

    return NextResponse.json({ post: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  try {
    const body = (await req.json()) as {
      id?: string;
      status?: "verified" | "rejected" | "closed" | "pending_verification";
      adminNote?: string;
      teamName?: string;
      projectTitle?: string;
      domainSlug?: string;
      departmentCode?: string;
      subject?: string;
      problemStatement?: string;
      abstract?: string;
      repoUrl?: string | null;
    };

    if (!body.id) {
      return NextResponse.json({ error: "id is required." }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.status !== undefined) {
      const allowedStatuses = ["verified", "rejected", "closed", "pending_verification"];
      if (!allowedStatuses.includes(body.status)) {
        return NextResponse.json({ error: "Invalid guild post status." }, { status: 400 });
      }
      updatePayload.status = body.status;
      if (body.status === "verified") {
        updatePayload.verified_at = new Date().toISOString();
      }
    }
    if (body.adminNote !== undefined) {
      updatePayload.admin_note = body.adminNote.trim() || null;
    }
    if (body.teamName !== undefined && body.teamName.trim()) {
      updatePayload.team_name = body.teamName.trim();
    }
    if (body.projectTitle !== undefined && body.projectTitle.trim()) {
      updatePayload.project_title = body.projectTitle.trim();
    }
    if (body.domainSlug !== undefined && body.domainSlug.trim()) {
      const slug = body.domainSlug.trim();
      const matched = GUILD_DOMAINS.find((d) => d.slug === slug);
      updatePayload.domain_slug = slug;
      if (matched) updatePayload.domain_name = matched.name;
    }
    if (body.departmentCode !== undefined && body.departmentCode.trim()) {
      updatePayload.department_code = body.departmentCode.trim().toUpperCase();
    }
    if (body.subject !== undefined && body.subject.trim()) {
      updatePayload.subject = body.subject.trim();
    }
    if (body.problemStatement !== undefined) {
      updatePayload.problem_statement = body.problemStatement.trim();
    }
    if (body.abstract !== undefined && body.abstract.trim()) {
      updatePayload.abstract = body.abstract.trim();
    }
    if (body.repoUrl !== undefined) {
      updatePayload.repo_url = body.repoUrl?.trim() || null;
    }

    const supabase = await getAdminClient();
    const { data, error } = await supabase
      .from("guild_posts")
      .update(updatePayload)
      .eq("id", body.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ post: data });
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id query parameter is required." }, { status: 400 });
  }

  const supabase = await getAdminClient();
  const { error } = await supabase.from("guild_posts").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, deletedId: id });
}
