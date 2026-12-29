"use client";

import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { JoinFieldInput } from "@/components/join/join-field";
import { CONSENT_ERROR, type JoinRole } from "@/lib/join";
import { checkValues, cleanValues, type JoinValues } from "@/lib/join-fields";
import { cn } from "@/lib/utils";

export function JoinForm({
  roles,
  initialCode,
  closedCode,
  source,
}: {
  roles: JoinRole[];
  initialCode: string;
  closedCode: string;
  source: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [roleCode, setRoleCode] = useState(initialCode);
  // Kept when switching roles, so shared questions do not have to be answered twice.
  const [values, setValues] = useState<JoinValues>({});
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ reference: string; roleTitle: string } | null>(null);

  const role = roles.find((item) => item.code === roleCode);
  const fields = role?.fields ?? [];
  const clearError = (key: string) => setErrors((current) => ({ ...current, [key]: undefined }));
  const showErrors = (next: Record<string, string | undefined>) => {
    setErrors(next);
    const order = ["roleCode", ...fields.map((item) => item.id), "consent"];
    const first = order.find((key) => next[key]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setFormError("");
    const found: Record<string, string> = role
      ? checkValues(fields, cleanValues(fields, values))
      : { roleCode: "Choose a role." };
    if (!consent) found.consent = CONSENT_ERROR;
    if (Object.keys(found).length > 0) return showErrors(found);

    setSending(true);
    try {
      const response = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleCode, values, consent, source, website }),
      });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reference?: string;
        roleTitle?: string;
        error?: string;
        errors?: Record<string, string>;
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
          <span className="text-foreground font-medium">{String(values.email ?? "").trim()}</span>.
          Open it and confirm that the application is yours. Check your spam folder if you do not
          see it.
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
          {roles.map((item) => (
            <label
              key={item.code}
              className={cn(
                "border-border bg-card has-focus-visible:ring-ring/50 flex cursor-pointer gap-3 rounded-lg border p-3 has-focus-visible:ring-[3px]",
                roleCode === item.code && "border-primary bg-secondary",
              )}
            >
              <input
                type="radio"
                name="roleCode"
                value={item.code}
                checked={roleCode === item.code}
                onChange={() => {
                  setRoleCode(item.code);
                  setErrors({});
                }}
                className="accent-primary mt-1"
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{item.title}</span>
                  <span className="text-muted-foreground font-mono text-xs">{item.code}</span>
                </span>
                {item.summary ? (
                  <span className="text-muted-foreground block text-sm whitespace-pre-line">
                    {item.summary}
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

        {role ? (
          <div className="grid gap-5 sm:grid-cols-2">
            {fields.map((item) => (
              <JoinFieldInput
                key={item.id}
                field={item}
                value={values[item.id] ?? ""}
                error={errors[item.id]}
                onChange={(value) => {
                  setValues((current) => ({ ...current, [item.id]: value }));
                  clearError(item.id);
                }}
              />
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Choose a role to see its questions.</p>
        )}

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
              checked={consent}
              onChange={(event) => {
                setConsent(event.target.checked);
                clearError("consent");
              }}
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
