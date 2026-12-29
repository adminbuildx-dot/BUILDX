"use client";

import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import {
  MOTIVATION_MAX,
  cleanJoinInput,
  validateJoinInput,
  type JoinErrors,
  type JoinInput,
  type JoinRole,
} from "@/lib/join";
import { cn } from "@/lib/utils";

const selectClass =
  "border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-danger h-9 w-full rounded-lg border px-3 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

export function JoinForm({
  roles,
  departments,
  initialCode,
  closedCode,
  source,
}: {
  roles: JoinRole[];
  departments: { code: string; name: string }[];
  initialCode: string;
  closedCode: string;
  source: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<JoinInput>({
    roleCode: initialCode,
    fullName: "",
    email: "",
    phone: "",
    rollNumber: "",
    departmentCode: "",
    studyYear: "",
    skills: "",
    workUrl: "",
    motivation: "",
    consent: false,
    source,
  });
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<JoinErrors>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ reference: string; roleTitle: string } | null>(null);

  const set = <K extends keyof JoinInput>(key: K, value: JoinInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const field = (key: Exclude<keyof JoinInput, "consent">) => ({
    name: key,
    value: values[key],
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
    ) => set(key, event.target.value),
  });
  const showErrors = (next: JoinErrors) => {
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setFormError("");
    const found = validateJoinInput(cleanJoinInput(values));
    if (Object.keys(found).length > 0) return showErrors(found);

    setSending(true);
    try {
      const response = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, website }),
      });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reference?: string;
        roleTitle?: string;
        error?: string;
        errors?: JoinErrors;
      } | null;
      if (!response.ok || !result?.ok || !result.reference) {
        if (result?.errors) showErrors(result.errors);
        setFormError(result?.error ?? "Your application could not be sent. Please try again.");
        return;
      }
      setDone({ reference: result.reference, roleTitle: result.roleTitle ?? "" });
      window.scrollTo({ top: 0 });
    } catch {
      setFormError("Your application could not be sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="max-w-xl space-y-5 py-8" role="status">
        <h1 className="text-3xl font-bold tracking-tight">Application received</h1>
        <p className="text-muted-foreground">
          Thank you for applying for {done.roleTitle}. We are sending a confirmation to{" "}
          <span className="text-foreground font-medium">{values.email.trim()}</span>. Open it and
          confirm that the application is yours. Check your spam folder if you do not see it.
        </p>
        <div className="border-border border-y py-4">
          <p className="text-muted-foreground text-sm">Your reference</p>
          <p className="font-mono text-2xl font-semibold">{done.reference}</p>
        </div>
        <p className="text-muted-foreground text-sm">
          Take a screenshot so you can quote it if you contact us.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Join the BuildX team
        </h1>
        <p className="text-muted-foreground leading-relaxed">
          Help build the platform where SVCE students share their projects. The form takes about two
          minutes, and you do not need an account. Each student can apply once, with an @svce.edu.in
          email.
        </p>
        <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-sm">
          <li>Apply for a role</li>
          <li>We read your application</li>
          <li>Short conversation if you are shortlisted</li>
          <li>We tell shortlisted applicants the result</li>
        </ol>
      </div>

      <form ref={formRef} onSubmit={submit} noValidate className="grid gap-5">
        {closedCode ? (
          <p role="status" className="border-border rounded-md border px-3 py-2 text-sm">
            {closedCode} is not taking applications. You can still apply for the roles below.
          </p>
        ) : null}
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">
            Role <span className="text-danger">*</span>
          </legend>
          {roles.map((role) => (
            <label
              key={role.code}
              className={cn(
                "border-border bg-card has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-[3px]",
                values.roleCode === role.code && "border-primary bg-secondary",
              )}
            >
              <input
                type="radio"
                name="roleCode"
                value={role.code}
                checked={values.roleCode === role.code}
                onChange={() => set("roleCode", role.code)}
                className="accent-primary mt-1"
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{role.title}</span>
                  <span className="text-muted-foreground font-mono text-xs">{role.code}</span>
                </span>
                {role.summary ? (
                  <span className="text-muted-foreground block text-sm whitespace-pre-line">
                    {role.summary}
                  </span>
                ) : null}
              </span>
            </label>
          ))}
          {errors.roleCode ? (
            <p role="alert" className="text-danger text-xs font-medium">
              {errors.roleCode}
            </p>
          ) : null}
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="join-name" label="Full name" required error={errors.fullName}>
            <Input {...field("fullName")} autoComplete="name" maxLength={100} />
          </FormField>
          <FormField id="join-phone" label="Mobile number" required error={errors.phone}>
            <Input {...field("phone")} type="tel" autoComplete="tel" maxLength={20} />
          </FormField>
          <FormField id="join-email" label="College email" required error={errors.email}>
            <Input
              {...field("email")}
              type="email"
              autoComplete="email"
              maxLength={160}
              placeholder="you@svce.edu.in"
            />
          </FormField>
          <FormField id="join-roll" label="Roll number" required error={errors.rollNumber}>
            <Input {...field("rollNumber")} maxLength={20} />
          </FormField>
          <FormField id="join-department" label="Department">
            <select {...field("departmentCode")} className={selectClass}>
              <option value="">Select</option>
              {departments.map((department) => (
                <option key={department.code} value={department.code}>
                  {department.code} · {department.name}
                </option>
              ))}
              <option value="Other">Other</option>
            </select>
          </FormField>
          <FormField id="join-year" label="Year" error={errors.studyYear}>
            <select {...field("studyYear")} className={selectClass}>
              <option value="">Select</option>
              <option value="1">1st year</option>
              <option value="2">2nd year</option>
              <option value="3">3rd year</option>
              <option value="4">4th year</option>
              <option value="5">Graduate</option>
            </select>
          </FormField>
        </div>

        <FormField id="join-skills" label="Skills or tools you use">
          <Input {...field("skills")} maxLength={300} placeholder="React, Figma, public speaking" />
        </FormField>
        <FormField id="join-work" label="Link to your work" error={errors.workUrl}>
          <Input
            {...field("workUrl")}
            type="url"
            maxLength={300}
            placeholder="https://github.com/you"
          />
        </FormField>
        <FormField
          id="join-why"
          label="Why do you want to join?"
          required
          error={errors.motivation}
          description={`${values.motivation.length}/${MOTIVATION_MAX}`}
        >
          <Textarea {...field("motivation")} rows={5} maxLength={MOTIVATION_MAX} />
        </FormField>

        <div aria-hidden="true" className="absolute left-[-9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              name="consent"
              checked={values.consent}
              onChange={(event) => set("consent", event.target.checked)}
              className="accent-primary mt-0.5 size-4"
            />
            <span>BuildX staff may keep these details and contact me about this application.</span>
          </label>
          {errors.consent ? (
            <p role="alert" className="text-danger text-xs font-medium">
              {errors.consent}
            </p>
          ) : null}
        </div>

        {formError ? (
          <p role="alert" className="text-danger text-sm font-medium">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={sending} className="w-full sm:w-fit">
          {sending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {sending ? "Sending" : "Send application"}
        </Button>
      </form>
    </div>
  );
}
