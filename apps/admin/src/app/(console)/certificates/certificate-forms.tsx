"use client";

import { ConfirmDialog } from "@buildx/ui/blocks/confirm-dialog";
import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { FormField } from "@buildx/ui/components/form-field";
import { Input, Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { useAction } from "next-safe-action/hooks";
import { useRef } from "react";
import { issueCertificateAction, revokeCertificateAction } from "./actions";

const msg = (e: { serverError?: string }) => e.serverError ?? "Check the form and try again.";

export function IssueForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const { execute, isPending } = useAction(issueCertificateAction, {
    onSuccess: ({ data }) => {
      toast.success("Certificate issued.");
      formRef.current?.reset();
    },
    onError: ({ error }) => toast.error(msg(error)),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Issue certificate</CardTitle>
        <CardDescription>Issue a certificate for an existing student profile.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          ref={formRef}
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            execute({
              studentId: String(fd.get("studentId")),
              certificateNumber: String(fd.get("certificateNumber")),
              title: String(fd.get("title")),
              description: String(fd.get("description") || ""),
              issuingOrganization: String(fd.get("issuingOrganization") || ""),
            });
          }}
        >
          <FormField id="studentId" label="Student profile ID">
            <Input name="studentId" required />
          </FormField>
          <FormField id="certificateNumber" label="Certificate number">
            <Input name="certificateNumber" required maxLength={100} />
          </FormField>
          <FormField id="title" label="Certificate title">
            <Input name="title" required maxLength={200} />
          </FormField>
          <FormField id="issuingOrganization" label="Issuing organization">
            <Input name="issuingOrganization" maxLength={200} />
          </FormField>
          <FormField id="description" label="Description" className="md:col-span-2">
            <Textarea name="description" rows={3} maxLength={5000} />
          </FormField>
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Issuing…" : "Issue certificate"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function RevokeButton({ certificateId }: { certificateId: string }) {
  const { executeAsync } = useAction(revokeCertificateAction);
  return (
    <ConfirmDialog
      trigger={
        <Button size="sm" variant="ghost" className="text-danger">
          Revoke
        </Button>
      }
      title="Revoke this certificate?"
      description="The public verification page will show it as revoked. This can't be undone."
      confirmLabel="Revoke"
      destructive
      onConfirm={async () => {
        const reason = window.prompt("Reason for revoking (shown in the audit log)")?.trim();
        if (!reason || reason.length < 3) return void toast.error("A reason is required.");
        const res = await executeAsync({ certificateId, reason });
        if (res?.serverError) toast.error(res.serverError);
        else toast.success("Certificate revoked.");
      }}
    />
  );
}
