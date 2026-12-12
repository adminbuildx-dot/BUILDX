"use client";

import { Button } from "@buildx/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@buildx/ui/components/card";
import { Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { replyToTicketAction } from "../actions";

export function TicketReplyBox({ ticketId }: { ticketId: string }) {
  const [message, setMessage] = useState("");
  const reply = useAction(replyToTicketAction, {
    onSuccess: () => {
      toast.success("Reply saved.");
      setMessage("");
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Could not save reply."),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Reply</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Write a support response…"
          maxLength={5000}
          rows={5}
        />
        <div className="flex justify-end">
          <Button
            disabled={reply.isPending || !message.trim()}
            onClick={() => reply.execute({ ticketId, message })}
          >
            {reply.isPending ? "Saving…" : "Send reply"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
