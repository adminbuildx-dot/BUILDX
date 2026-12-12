import { requirePermission } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Badge } from "@buildx/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@buildx/ui/components/card";
import { formatDateTime } from "@buildx/utils";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketReplyBox } from "./thread-controls";

export const metadata: Metadata = { title: "Support ticket" };

export default async function SupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("tickets:read");
  const { id } = await params;
  const supabase = await createClient();
  const { data: ticket, error: ticketError } = await supabase
    .from("buildx_support_tickets")
    .select("id, ticket_number, subject, description, status, priority, submitted_by, created_at")
    .eq("id", id)
    .maybeSingle();
  if (ticketError) throw ticketError;
  if (!ticket) notFound();

  const { data: messages, error: messagesError } = await supabase
    .from("buildx_support_messages")
    .select("id, sender_id, message, created_at")
    .eq("ticket_id", id)
    .order("created_at", { ascending: true });
  if (messagesError) throw messagesError;

  const senderIds = [
    ...new Set([ticket.submitted_by, ...(messages ?? []).map((item) => item.sender_id)]),
  ];
  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", senderIds);
  if (profilesError) throw profilesError;
  const names = new Map(
    (profiles ?? []).map((profile) => [profile.id, profile.full_name ?? "BuildX user"]),
  );

  return (
    <div className="grid max-w-4xl gap-4">
      <PageHeader
        title={ticket.subject}
        description={`${ticket.ticket_number} · Submitted by ${names.get(ticket.submitted_by) ?? "BuildX user"}`}
        breadcrumbs={[
          { label: "Support tickets", href: "/inbox" },
          { label: ticket.ticket_number },
        ]}
        actions={<Badge>{ticket.status}</Badge>}
      />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base">Request</CardTitle>
          <span className="text-muted-foreground text-sm">{ticket.priority}</span>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-3 text-sm">{formatDateTime(ticket.created_at)}</p>
          <p className="text-sm whitespace-pre-wrap">{ticket.description}</p>
        </CardContent>
      </Card>
      {(messages ?? []).map((message) => (
        <Card key={message.id}>
          <CardHeader>
            <CardTitle className="text-sm">
              {names.get(message.sender_id) ?? "BuildX user"}
            </CardTitle>
            <p className="text-muted-foreground text-xs">{formatDateTime(message.created_at)}</p>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{message.message}</p>
          </CardContent>
        </Card>
      ))}
      <TicketReplyBox ticketId={ticket.id} />
      <Link href="/inbox" className="text-primary text-sm underline">
        Back to support tickets
      </Link>
    </div>
  );
}
