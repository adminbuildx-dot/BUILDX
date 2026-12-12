import { requirePermission } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { EmptyState } from "@buildx/ui/blocks/states";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Badge } from "@buildx/ui/components/badge";
import { timeAgo } from "@buildx/utils";
import { LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Support tickets" };

export default async function SupportTicketsPage() {
  await requirePermission("tickets:read");
  const { data: tickets, error } = await (
    await createClient()
  )
    .from("buildx_support_tickets")
    .select("id, ticket_number, subject, status, priority, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;

  return (
    <div>
      <PageHeader
        title="Support tickets"
        description="Production support requests submitted by BuildX users."
      />
      {tickets?.length ? (
        <ul className="bg-card divide-y rounded-xl border">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <Link
                href={`/inbox/${ticket.id}`}
                className="hover:bg-muted/50 flex items-center gap-4 p-4"
              >
                <LifeBuoy className="text-muted-foreground h-5 w-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{ticket.subject}</p>
                  <p className="text-muted-foreground text-sm">
                    {ticket.ticket_number} · {timeAgo(ticket.created_at)}
                  </p>
                </div>
                <Badge variant="outline">{ticket.priority}</Badge>
                <Badge>{ticket.status}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={LifeBuoy}
          title="No support tickets"
          description="New support requests will appear here."
        />
      )}
    </div>
  );
}
