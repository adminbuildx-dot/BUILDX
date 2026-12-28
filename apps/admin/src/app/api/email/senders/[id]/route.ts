import { NextRequest, NextResponse } from "next/server";
import { guardMutation } from "@/lib/api-guard";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      displayName?: string;
      emailAddress?: string;
      isEnabled?: boolean;
    };

    const patch: {
      display_name?: string;
      email_address?: string;
      is_enabled?: boolean;
    } = {};
    if (typeof body.displayName === "string") {
      const name = body.displayName.trim();
      if (name.length < 2) {
        return NextResponse.json({ error: "Display name is too short." }, { status: 400 });
      }
      patch.display_name = name;
    }
    if (typeof body.emailAddress === "string") {
      const email = body.emailAddress.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
      }
      patch.email_address = email;
    }
    if (typeof body.isEnabled === "boolean") {
      patch.is_enabled = body.isEnabled;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No fields provided to update." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    const { data, error } = await supabase
      .from("email_sender_identities")
      .update(patch)
      .eq("id", id)
      .select("id, email_address, display_name, is_system, is_enabled, owner_user_id, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      sender: {
        id: data.id,
        emailAddress: data.email_address,
        displayName: data.display_name,
        isSystem: data.is_system,
        isEnabled: data.is_enabled,
        ownerUserId: data.owner_user_id,
        createdAt: data.created_at,
      },
    });
  } catch {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const { id } = await context.params;
  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());

  const { data: existing } = await supabase
    .from("email_sender_identities")
    .select("id, is_system")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Sub-mail identity not found." }, { status: 404 });
  }
  if (existing.is_system) {
    return NextResponse.json(
      { error: "System sender identities cannot be deleted (you can disable them instead)." },
      { status: 400 },
    );
  }

  // Preserve all historical emails by reassigning FK rows to a system identity before removing
  const { data: fallback } = await supabase
    .from("email_sender_identities")
    .select("id")
    .neq("id", id)
    .order("is_system", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fallback?.id) {
    await supabase
      .from("email_outbox")
      .update({ sender_identity_id: fallback.id })
      .eq("sender_identity_id", id);
  }

  const { error } = await supabase.from("email_sender_identities").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, id });
}
