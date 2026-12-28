import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-guard";
import {
  createOrSubmitDomain,
  deleteOrSubmitDomain,
  getOrganizationBundle,
  updateOrSubmitDomain,
  type DomainUpsertInput,
} from "@/lib/organizations";
import { canManageOrganizationDomains, canViewOrganization } from "@/lib/permissions";
import { getOrganizationBundleFromSupabase } from "@/lib/queries/organizations";
import { getDataBackendMode } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

async function loadOrgBundle(id: string, user: Parameters<typeof getOrganizationBundle>[1]) {
  return getDataBackendMode() === "supabase"
    ? getOrganizationBundleFromSupabase(id, user)
    : getOrganizationBundle(id, user);
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!canViewOrganization(auth.user, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const bundle = await loadOrgBundle(id, auth.user);
  if (!bundle) {
    return NextResponse.json({ error: "Organization not found." }, { status: 404 });
  }
  return NextResponse.json({ domains: bundle.domains });
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, { requireOrigin: true });
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!canManageOrganizationDomains(auth.user, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as DomainUpsertInput & { asDraft?: boolean };
    const res = await createOrSubmitDomain(id, body, auth.user, {
      asDraft: Boolean(body.asDraft),
    });
    const bundle = await loadOrgBundle(id, auth.user);
    return NextResponse.json({ ...res, bundle }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create domain.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, { requireOrigin: true });
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!canManageOrganizationDomains(auth.user, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      domainId?: string;
      name?: string;
      description?: string;
      status?: "Active" | "Inactive";
      leadMemberId?: string | null;
      asDraft?: boolean;
    };
    if (!body.domainId) {
      return NextResponse.json({ error: "domainId is required." }, { status: 400 });
    }
    const res = await updateOrSubmitDomain(
      id,
      body.domainId,
      {
        name: body.name,
        description: body.description,
        status: body.status,
        leadMemberId: body.leadMemberId ?? undefined,
      },
      auth.user,
      { asDraft: Boolean(body.asDraft) },
    );
    const bundle = await loadOrgBundle(id, auth.user);
    return NextResponse.json({ ...res, bundle });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update domain.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, { requireOrigin: true });
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (!canManageOrganizationDomains(auth.user, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const queryDomainId = req.nextUrl.searchParams.get("domainId")?.trim();
  let bodyDomainId: string | undefined;
  if (!queryDomainId) {
    try {
      const body = (await req.json()) as { domainId?: string };
      bodyDomainId = body.domainId?.trim();
    } catch {
      bodyDomainId = undefined;
    }
  }
  const domainId = queryDomainId || bodyDomainId;
  if (!domainId) {
    return NextResponse.json({ error: "domainId is required." }, { status: 400 });
  }

  try {
    const res = await deleteOrSubmitDomain(id, domainId, auth.user);
    const bundle = await loadOrgBundle(id, auth.user);
    return NextResponse.json({ ...res, bundle });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete domain.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
