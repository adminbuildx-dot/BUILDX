"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { AuthCardShell } from "@/components/auth/auth-card-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { STUDY_YEAR_OPTIONS } from "@/lib/auth-config";
import { checkDetails, type StudentDetailErrors, type StudentDetails } from "@/lib/student-details";
import { useStudentStore } from "@/lib/student-store";

const selectClass =
  "border-input focus-visible:ring-ring/50 aria-invalid:border-danger flex h-10 w-full min-w-0 rounded-md border bg-card px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]";

/** Shown in place of every portal page until a new student has given these once. */
export function FirstDetails({ saved }: { saved: StudentDetails }) {
  const { state, actions } = useStudentStore();
  const [details, setDetails] = useState(saved);
  const [errors, setErrors] = useState<StudentDetailErrors>({});
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<StudentDetails>) => {
    setDetails((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as keyof StudentDetails];
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setProblem("");
    const found = checkDetails(details);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`first-${first}`)?.focus();
      return;
    }
    setSaving(true);
    const result = await actions.saveFirstDetails(details);
    if (!result.ok) setProblem(result.error ?? "That was not saved. Please try again.");
    setSaving(false);
  };

  return (
    <AuthCardShell title="Tell us who you are" subtitle="We only ask once.">
      <form onSubmit={submit} noValidate className="grid gap-4">
        <FormField
          label="Roll number"
          htmlFor="first-rollNumber"
          required
          error={errors.rollNumber}
        >
          <Input
            id="first-rollNumber"
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={24}
            className="h-10 uppercase"
            value={details.rollNumber}
            onChange={(event) => set({ rollNumber: event.target.value })}
          />
        </FormField>
        <FormField
          label="Department"
          htmlFor="first-departmentCode"
          required
          error={errors.departmentCode}
        >
          <select
            id="first-departmentCode"
            className={selectClass}
            value={details.departmentCode}
            onChange={(event) => set({ departmentCode: event.target.value })}
          >
            <option value="">Select</option>
            {state.departments.map((department) => (
              <option key={department.code} value={department.code}>
                {department.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Year" htmlFor="first-studyYear" required error={errors.studyYear}>
          <select
            id="first-studyYear"
            className={selectClass}
            value={details.studyYear}
            onChange={(event) => set({ studyYear: event.target.value })}
          >
            <option value="">Select</option>
            {STUDY_YEAR_OPTIONS.map((year) => (
              <option key={year.value} value={String(year.value)}>
                {year.label}
              </option>
            ))}
          </select>
        </FormField>
        {problem ? (
          <p role="alert" className="text-danger text-sm font-medium">
            {problem}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={saving} className="w-full">
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Continue
        </Button>
      </form>
      <p className="text-muted-foreground text-center text-sm break-words">
        Signed in as {state.viewer.email}.{" "}
        <button
          type="button"
          onClick={() => void actions.signOut()}
          className="text-foreground cursor-pointer font-semibold underline underline-offset-4"
        >
          Log out
        </button>
      </p>
    </AuthCardShell>
  );
}
