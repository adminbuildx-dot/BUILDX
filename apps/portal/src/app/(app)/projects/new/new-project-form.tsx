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
import { Input, Textarea } from "@buildx/ui/components/input";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { fieldError, firstError } from "@/lib/action-errors";
import { createProjectAction } from "../actions";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";
const list = (v: string) =>
  v
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

export function NewProjectForm({ departments }: { departments: { id: string; label: string }[] }) {
  const [kind, setKind] = useState<"solo" | "team">("solo");
  const { execute, result, isPending } = useAction(createProjectAction);
  const fe = (k: string) => fieldError(result, k);

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const s = (k: string) => String(fd.get(k) ?? "");
        execute({
          title: s("title"),
          tagline: s("tagline"),
          problem: s("problem") || undefined,
          solution: s("solution") || undefined,
          impact: s("impact") || undefined,
          departmentId: s("departmentId"),
          kind,
          repoUrl: s("repoUrl"),
          demoUrl: s("demoUrl"),
          videoUrl: s("videoUrl"),
          techStack: list(s("techStack")),
          inviteEmails: kind === "team" ? list(s("inviteEmails")) : [],
        });
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Basics</CardTitle>
          <CardDescription>What is it, in one line?</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <FormField id="title" label="Project title" error={fe("title")}>
            <Input name="title" required maxLength={100} />
          </FormField>
          <FormField
            id="tagline"
            label="Tagline"
            description="Max 160 characters."
            error={fe("tagline")}
          >
            <Input name="tagline" required maxLength={160} />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="departmentId" label="Department" error={fe("departmentId")}>
              <select name="departmentId" className={selectClass} required defaultValue="">
                <option value="" disabled>
                  Select
                </option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FormField>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Built by</legend>
              <div className="flex gap-2">
                {(["solo", "team"] as const).map((k) => (
                  <Button
                    key={k}
                    type="button"
                    variant={kind === k ? "default" : "outline"}
                    size="sm"
                    aria-pressed={kind === k}
                    onClick={() => setKind(k)}
                  >
                    {k === "solo" ? "Just me" : "A team"}
                  </Button>
                ))}
              </div>
            </fieldset>
          </div>
          {kind === "team" ? (
            <FormField
              id="inviteEmails"
              label="Invite teammates"
              description="College emails, comma separated (max 8). They'll get an email invite."
              error={fe("inviteEmails")}
            >
              <Textarea name="inviteEmails" rows={2} />
            </FormField>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Story</CardTitle>
          <CardDescription>
            Reviewers score problem, solution and impact against the rubric.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <FormField id="problem" label="Problem" error={fe("problem")}>
            <Textarea name="problem" rows={4} />
          </FormField>
          <FormField id="solution" label="Solution" error={fe("solution")}>
            <Textarea name="solution" rows={4} />
          </FormField>
          <FormField id="impact" label="Impact" error={fe("impact")}>
            <Textarea name="impact" rows={3} />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Links & stack</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <FormField id="repoUrl" label="Repository URL" error={fe("repoUrl")}>
            <Input name="repoUrl" type="url" placeholder="https://github.com/…" />
          </FormField>
          <FormField id="demoUrl" label="Live demo URL" error={fe("demoUrl")}>
            <Input name="demoUrl" type="url" />
          </FormField>
          <FormField id="videoUrl" label="Demo video URL" error={fe("videoUrl")}>
            <Input name="videoUrl" type="url" placeholder="YouTube or Drive link" />
          </FormField>
          <FormField
            id="techStack"
            label="Tech stack"
            description="Comma separated"
            error={fe("techStack")}
          >
            <Input name="techStack" placeholder="Next.js, Supabase, Flutter" />
          </FormField>
          {/* TODO(portal): cover image + gallery via FileUploader + presignUploadAction (kind projectImage). */}
        </CardContent>
      </Card>

      {result.serverError ? (
        <p role="alert" className="text-danger text-sm font-medium">
          {firstError(result)}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating…" : "Create draft"}
        </Button>
      </div>
    </form>
  );
}
