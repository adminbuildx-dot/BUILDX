import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { sanitizePlainText, validateReplyMessage } from "@/lib/support-validation";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase is not configured." }, { status: 503 });
  }

  const { id: ticketId } = await context.params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase unavailable." }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  let body: { body?: string; reopen?: boolean };
  try {
    body = (await request.json()) as { body?: string; reopen?: boolean };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const isReopen = Boolean(body.reopen);
  const rawBody =
    (body.body ?? "").trim() ||
    (isReopen ? "Reopening ticket: I am still facing this issue and need further assistance." : "");
  const validationErr = validateReplyMessage(rawBody);
  if (validationErr) {
    return NextResponse.json({ ok: false, error: validationErr }, { status: 400 });
  }

  const adminClient = createAdminSupabaseClient();
  const dbClient = adminClient ?? supabase;

  const [{ data: ticket }, { data: profile }] = await Promise.all([
    dbClient
      .from("support_tickets")
      .select("id, student_id, status, reference_number, subject")
      .eq("id", ticketId)
      .maybeSingle(),
    dbClient.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);

  if (!ticket || ticket.student_id !== user.id) {
    return NextResponse.json(
      { ok: false, error: "Support ticket not found or unauthorized." },
      { status: 404 },
    );
  }

  if (ticket.status === "closed" && !isReopen) {
    return NextResponse.json(
      {
        ok: false,
        error: "This ticket is closed. Click Reopen Ticket to continue the conversation.",
      },
      { status: 400 },
    );
  }

  const wasResolvedOrClosed = ticket.status === "resolved" || ticket.status === "closed";
  if (isReopen || wasResolvedOrClosed) {
    // Reopen ticket BEFORE inserting into ticket_messages so RLS and state stay aligned
    await dbClient
      .from("support_tickets")
      .update({
        status: "in_progress",
        unread_admin_reply_count: 0,
        updated_at: new Date().toISOString(),
      })
      .eq("id", ticketId);
  }

  const cleanBody = sanitizePlainText(rawBody.trim());
  const { data: inserted, error: insertError } = await dbClient
    .from("ticket_messages")
    .insert({
      ticket_id: ticketId,
      author_id: user.id,
      author_name: profile?.full_name ?? "Student",
      author_role: "student",
      body: cleanBody,
      is_internal: false,
    })
    .select("*")
    .single();

  if (insertError || !inserted) {
    return NextResponse.json(
      { ok: false, error: insertError?.message ?? "Failed to send reply." },
      { status: 400 },
    );
  }

  await dbClient
    .from("support_tickets")
    .update({
      ...(isReopen || wasResolvedOrClosed ? { status: "in_progress" } : {}),
      updated_at: inserted.created_at,
      unread_admin_reply_count: 0,
    })
    .eq("id", ticketId);

  // Mirror student reply & reopen status into buildx_support_tickets / buildx_support_messages
  if (adminClient) {
    await adminClient
      .from("buildx_support_messages")
      .insert({
        ticket_id: ticketId,
        sender_id: user.id,
        message: cleanBody,
        created_at: inserted.created_at,
      })
      .then(
        () => undefined,
        () => undefined,
      );

    if (isReopen || wasResolvedOrClosed) {
      await adminClient
        .from("buildx_support_tickets")
        .update({
          status: "reopened",
          updated_at: inserted.created_at,
        })
        .eq("id", ticketId)
        .then(
          () => undefined,
          () => undefined,
        );

      await adminClient
        .from("buildx_audit_logs")
        .insert({
          actor_id: user.id,
          action: "Status Updated",
          entity_table: "buildx_support_tickets",
          entity_id: ticketId,
          metadata: {
            previousValue: ticket.status,
            newValue: "Reopened",
            reasonOrNote: cleanBody,
          },
        })
        .then(
          () => undefined,
          () => undefined,
        );
    } else {
      await adminClient
        .from("buildx_support_tickets")
        .update({ updated_at: inserted.created_at })
        .eq("id", ticketId)
        .then(
          () => undefined,
          () => undefined,
        );
    }
  }

  return NextResponse.json(
    { ok: true, reopened: isReopen || wasResolvedOrClosed, message: inserted },
    { status: 201 },
  );
}
