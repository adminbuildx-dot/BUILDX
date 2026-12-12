"use client";

import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { FormField } from "@buildx/ui/components/form-field";
import { Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startReviewAction, submitReviewAction } from "../actions";

function errorMessage(error: { serverError?: string; validationErrors?: unknown }) {
  if (error.serverError) return error.serverError;
  const validation = error.validationErrors as
    { formErrors?: string[]; fieldErrors?: Record<string, string[]> } | undefined;
  return (
    validation?.formErrors?.[0] ??
    Object.values(validation?.fieldErrors ?? {}).flat()[0] ??
    "The review action could not be completed."
  );
}

export function StartReviewButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { execute, isPending } = useAction(startReviewAction, {
    onSuccess: ({ data }) => {
      if (data?.auditRecorded === false) {
        toast.warning("Review started, but its audit log could not be recorded.");
      } else {
        toast.success("Review started.");
      }
      router.refresh();
    },
    onError: ({ error }) => toast.error(errorMessage(error)),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Start review</CardTitle>
        <CardDescription>
          Record that you have taken responsibility for reviewing this submission.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button className="w-full" disabled={isPending} onClick={() => execute({ projectId })}>
          {isPending ? "Starting…" : "Start review"}
        </Button>
      </CardContent>
    </Card>
  );
}

export function ReviewForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [action, setAction] = useState<"approved" | "rejected" | "requested_changes">("approved");
  const { execute, isPending } = useAction(submitReviewAction, {
    onSuccess: ({ data }) => {
      if (data?.auditRecorded === false) {
        toast.warning("Review decision saved, but its audit log could not be recorded.");
      } else {
        toast.success("Review decision saved.");
      }
      router.refresh();
    },
    onError: ({ error }) => toast.error(errorMessage(error)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Review decision</CardTitle>
        <CardDescription>
          The production review function records your administrator identity and review history.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            execute({
              projectId,
              action,
              comments: String(form.get("comments") ?? ""),
            });
          }}
        >
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Decision</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["approved", "Approve"],
                  ["requested_changes", "Request information"],
                  ["rejected", "Reject"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={
                    action === value
                      ? value === "rejected"
                        ? "destructive"
                        : "default"
                      : "outline"
                  }
                  aria-pressed={action === value}
                  onClick={() => setAction(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>
          <FormField
            id="comments"
            label={action === "requested_changes" ? "Information required" : "Comments"}
          >
            <Textarea
              id="comments"
              name="comments"
              rows={5}
              required={action === "requested_changes"}
              maxLength={5000}
            />
          </FormField>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Save review"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
