"use server";

import { permissionActionClient } from "@buildx/auth/actions";
import { audit } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { AppError } from "@buildx/utils";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export const replyToTicketAction = permissionActionClient("tickets:write")
  .metadata({ actionName: "support.reply" })
  .inputSchema(
    z.object({
      ticketId: z.uuid(),
      message: z.string().trim().min(1).max(5000),
    }),
  )
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: ticket, error: ticketError } = await supabase
      .from("buildx_support_tickets")
      .select("id")
      .eq("id", parsedInput.ticketId)
      .maybeSingle();
    if (ticketError) throw new AppError("INTERNAL", "The support ticket could not be loaded.");
    if (!ticket) throw new AppError("NOT_FOUND", "Support ticket not found.");

    const { data: reply, error } = await supabase
      .from("buildx_support_messages")
      .insert({
        ticket_id: ticket.id,
        sender_id: access.userId,
        message: parsedInput.message,
      })
      .select("id")
      .single();
    if (error) throw new AppError("INTERNAL", "The support reply could not be saved.");

    await audit({
      access,
      action: "support.ticket_replied",
      entityType: "buildx_support_tickets",
      entityId: ticket.id,
    });
    revalidatePath(`/inbox/${ticket.id}`);
    revalidatePath("/inbox");
    return { id: reply.id };
  });
