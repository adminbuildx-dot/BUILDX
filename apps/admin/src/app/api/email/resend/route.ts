import { NextRequest, NextResponse } from "next/server";
import { guardMutation, requireStaffAuth } from "@/lib/api-guard";
import { enqueueEmailOutboxRows } from "@/lib/supabase/outbox";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Direct Resend email API for Admin Dashboard & custom automations.
 * Accepts any verified sub-mail (e.g. events@support.buildxsvce.me) via
 * `senderIdentityId` or `fromEmail`/`fromName`, sends live through Resend,
 * and stores the sent record in `public.email_outbox`.
 */
export async function POST(req: NextRequest) {
  const denied = await guardMutation(req);
  if (denied) return denied;

  const auth = await requireStaffAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return NextResponse.json(
      { error: "RESEND_API_KEY is not configured in .env.local." },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json()) as {
      to?: string | string[];
      subject?: string;
      text?: string;
      html?: string;
      senderIdentityId?: string;
      fromName?: string;
      fromEmail?: string;
      replyTo?: string;
    };

    const rawTo = Array.isArray(body.to) ? body.to : body.to ? [body.to] : [];
    const recipients = rawTo
      .map((e) => String(e).trim().toLowerCase())
      .filter((e) => EMAIL_RE.test(e));
    const subject = String(body.subject ?? "").trim();
    const text = String(body.text ?? "").trim();
    const html = typeof body.html === "string" && body.html.trim() ? body.html.trim() : undefined;

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: "At least one valid recipient email is required." },
        { status: 400 },
      );
    }
    if (!subject) {
      return NextResponse.json({ error: "Subject is required." }, { status: 400 });
    }
    if (!text && !html) {
      return NextResponse.json({ error: "Either text or html body is required." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());

    let senderName = body.fromName?.trim() || "BuildX Support";
    let senderEmail = body.fromEmail?.trim().toLowerCase() || "support@buildxsvce.me";
    let senderIdentityId: string | null = body.senderIdentityId ?? null;

    if (body.senderIdentityId) {
      const { data: senderRow } = await supabase
        .from("email_sender_identities")
        .select("id, display_name, email_address")
        .eq("id", body.senderIdentityId)
        .maybeSingle();
      if (senderRow) {
        senderIdentityId = senderRow.id;
        senderName = senderRow.display_name;
        senderEmail = senderRow.email_address;
      }
    }

    const fromHeader = `${senderName} <${senderEmail}>`;
    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromHeader,
        to: recipients,
        subject,
        text: text || undefined,
        html,
        reply_to: body.replyTo?.trim() || undefined,
      }),
    });

    const resendJson = (await resendRes.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!resendRes.ok) {
      await enqueueEmailOutboxRows(
        supabase,
        recipients.map((email) => ({
          toEmail: email,
          subject,
          textBody: text || html || "",
          status: "failed",
          senderIdentityId,
          replyTo: body.replyTo?.trim() || null,
          lastError: resendJson.message || `Resend HTTP ${resendRes.status}`,
          createdBy: auth.user.id,
          payload: {
            provider: "resend",
            fromName: senderName,
            fromEmail: senderEmail,
          },
        })),
      );
      return NextResponse.json(
        {
          ok: false,
          error: resendJson.message || `Resend returned HTTP ${resendRes.status}`,
        },
        { status: 502 },
      );
    }

    const outboxId = await enqueueEmailOutboxRows(
      supabase,
      recipients.map((email) => ({
        toEmail: email,
        subject,
        textBody: text || html || "",
        status: "sent",
        senderIdentityId,
        replyTo: body.replyTo?.trim() || null,
        sentAt: new Date().toISOString(),
        createdBy: auth.user.id,
        payload: {
          provider: "resend",
          resend_id: resendJson.id ?? null,
          fromName: senderName,
          fromEmail: senderEmail,
          folder: "sent",
        },
      })),
    );

    return NextResponse.json({
      ok: true,
      resendId: resendJson.id ?? null,
      outboxId,
      from: fromHeader,
      to: recipients,
    });
  } catch {
    return NextResponse.json({ error: "Invalid Resend email payload." }, { status: 400 });
  }
}
