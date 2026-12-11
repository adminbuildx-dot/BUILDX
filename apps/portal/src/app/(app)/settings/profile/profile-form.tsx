"use client";

import { Button } from "@buildx/ui/components/button";
import { FormField } from "@buildx/ui/components/form-field";
import { Input, Textarea } from "@buildx/ui/components/input";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { fieldError, firstError } from "@/lib/action-errors";
import { updateProfileAction } from "./actions";

export type ProfileFormValues = {
  fullName: string;
  handle: string;
  githubUrl: string;
  linkedinUrl: string;
  bio: string;
};

export function ProfileForm({ values }: { values: ProfileFormValues }) {
  const router = useRouter();
  const { execute, result, isPending } = useAction(updateProfileAction, {
    onSuccess: () => {
      router.push("/profile");
      router.refresh();
    },
  });
  const fe = (key: string) => fieldError(result, key);

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const value = (key: string) => String(formData.get(key) ?? "");
        execute({
          fullName: value("fullName"),
          handle: value("handle"),
          githubUrl: value("githubUrl"),
          linkedinUrl: value("linkedinUrl"),
          bio: value("bio"),
        });
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="fullName" label="Full name" error={fe("fullName")}>
          <Input name="fullName" defaultValue={values.fullName} autoComplete="name" required />
        </FormField>
        <FormField
          id="handle"
          label="Handle"
          description="Use lowercase letters, numbers and hyphens."
          error={fe("handle")}
        >
          <Input name="handle" defaultValue={values.handle} required />
        </FormField>
        <FormField id="githubUrl" label="GitHub URL" error={fe("githubUrl")}>
          <Input name="githubUrl" type="url" defaultValue={values.githubUrl} />
        </FormField>
        <FormField id="linkedinUrl" label="LinkedIn URL" error={fe("linkedinUrl")}>
          <Input name="linkedinUrl" type="url" defaultValue={values.linkedinUrl} />
        </FormField>
      </div>
      <FormField id="bio" label="Short bio" error={fe("bio")}>
        <Textarea name="bio" rows={4} maxLength={500} defaultValue={values.bio} />
      </FormField>
      {result.serverError ? (
        <p role="alert" className="text-danger text-sm font-medium">
          {firstError(result)}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push("/profile")}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
