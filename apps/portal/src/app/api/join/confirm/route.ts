import { NextResponse } from "next/server";
import { fingerprint, isManageToken } from "@/lib/join-identity";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

/** Used by the private link in the confirmation email. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    token?: unknown;
    action?: unknown;
  } | null;
  const admin = createAdminSupabaseClient();
  if (!admin || !isManageToken(body?.token)) {
    return NextResponse.json({ ok: false, error: "This link is not valid." }, { status: 404 });
  }
  const tokenHash = fingerprint("token", body.token);
  const table = admin.from("buildx_join_applications");
  const query =
    body.action === "withdraw"
      ? table.delete()
      : body.action === "confirm"
        ? table.update({ email_confirmed_at: new Date().toISOString() })
        : null;
  if (!query) return NextResponse.json({ ok: false, error: "Unknown request." }, { status: 400 });

  const { data, error } = await query.eq("manage_token_hash", tokenHash).select("id").maybeSingle();
  if (error) {
    return NextResponse.json(
      { ok: false, error: "This could not be saved. Please try again." },
      { status: 500 },
    );
  }
  if (!data) {
    return NextResponse.json({ ok: false, error: "This link is not valid." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
