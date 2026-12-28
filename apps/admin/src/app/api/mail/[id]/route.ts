import { NextRequest, NextResponse } from "next/server";
import type { Json } from "@buildx/db/types";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import { mutateSingleMailOnServer, type SingleMailAction } from "@/lib/server-store";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_ACTIONS: SingleMailAction[] = [
  "mark_read",
  "mark_unread",
  "toggle_star",
  "move_to_trash",
  "restore",
  "delete_forever",
];

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const body = (await req.json()) as { action?: SingleMailAction; fast?: boolean };
    const action = body.action;
    if (!action || !ALLOWED_ACTIONS.includes(action)) {
      return NextResponse.json({ error: "Unsupported mail action." }, { status: 400 });
    }

    if (body.fast) {
      const auth = await requireStaffAuth(req);
      if (auth.errorResponse) return auth.errorResponse;
      const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());

      if (action === "delete_forever") {
        await supabase.from("email_outbox").delete().eq("id", id);
      } else if (action === "move_to_trash") {
        await supabase.from("email_outbox").update({ status: "archived" }).eq("id", id);
      } else if (action === "restore") {
        await supabase.from("email_outbox").update({ status: "sent" }).eq("id", id);
      } else {
        const { data: row } = await supabase
          .from("email_outbox")
          .select("payload")
          .eq("id", id)
          .maybeSingle();
        if (!row) {
          return NextResponse.json({ error: "Mail message not found." }, { status: 404 });
        }
        const prevPayload =
          row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
            ? (row.payload as Record<string, unknown>)
            : {};
        const nextPayload = { ...prevPayload };
        if (action === "mark_read") nextPayload.read = true;
        else if (action === "mark_unread") nextPayload.read = false;
        else if (action === "toggle_star") nextPayload.starred = !Boolean(prevPayload.starred);
        await supabase
          .from("email_outbox")
          .update({ payload: nextPayload as unknown as NonNullable<Json> })
          .eq("id", id);
      }
      return NextResponse.json({ ok: true });
    }

    const state = await mutateSingleMailOnServer(id, action);
    if (!state) {
      return NextResponse.json({ error: "Mail message not found." }, { status: 404 });
    }
    return NextResponse.json({ state });
  } catch {
    return NextResponse.json({ error: "Invalid mail mutation request." }, { status: 400 });
  }
}
