import { NextRequest, NextResponse } from "next/server";
import type { Json } from "@buildx/db/types";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import { bulkMutateMailOnServer, type BulkMailAction } from "@/lib/server-store";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_BULK_ACTIONS: BulkMailAction[] = [
  "mark_read",
  "mark_unread",
  "star",
  "unstar",
  "move_to_trash",
  "restore",
  "delete_forever",
  "empty_trash",
];

export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  try {
    const body = (await req.json()) as {
      ids?: string[];
      action?: BulkMailAction;
      fast?: boolean;
    };

    const action = body.action;
    if (!action || !ALLOWED_BULK_ACTIONS.includes(action)) {
      return NextResponse.json({ error: "Unsupported bulk mail action." }, { status: 400 });
    }

    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];

    if (action !== "empty_trash" && ids.length === 0) {
      return NextResponse.json({ error: "Select at least one message." }, { status: 400 });
    }

    if (body.fast) {
      const auth = await requireStaffAuth(req);
      if (auth.errorResponse) return auth.errorResponse;
      const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());

      if (action === "empty_trash") {
        await supabase.from("email_outbox").delete().eq("status", "archived");
      } else if (action === "delete_forever") {
        await supabase.from("email_outbox").delete().in("id", ids);
      } else if (action === "move_to_trash") {
        await supabase.from("email_outbox").update({ status: "archived" }).in("id", ids);
      } else if (action === "restore") {
        await supabase.from("email_outbox").update({ status: "sent" }).in("id", ids);
      } else if (ids.length > 0) {
        const { data: rows } = await supabase
          .from("email_outbox")
          .select("id, payload")
          .in("id", ids);
        await Promise.all(
          (rows ?? []).map((row) => {
            const prevPayload =
              row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
                ? (row.payload as Record<string, unknown>)
                : {};
            const nextPayload = { ...prevPayload };
            if (action === "mark_read") nextPayload.read = true;
            else if (action === "mark_unread") nextPayload.read = false;
            else if (action === "star") nextPayload.starred = true;
            else if (action === "unstar") nextPayload.starred = false;
            return supabase
              .from("email_outbox")
              .update({ payload: nextPayload as unknown as NonNullable<Json> })
              .eq("id", row.id);
          }),
        );
      }
      return NextResponse.json({ ok: true });
    }

    const state = await bulkMutateMailOnServer(ids, action);
    return NextResponse.json({ state });
  } catch {
    return NextResponse.json({ error: "Invalid bulk mail request." }, { status: 400 });
  }
}
