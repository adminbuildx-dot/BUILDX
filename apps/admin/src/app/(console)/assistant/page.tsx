"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { EmptyState, PageHeroBanner } from "@/components/common/UiPrimitives";
import { NumberField, TextField, Toggle } from "@/components/site/fields";
import { useSiteContent, useUnsavedWarning } from "@/components/site/useSiteContent";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input-primitives";
import { useBuildX } from "@/context/BuildXContext";
import type { AssistantSettings } from "@/lib/site-content";

function Suggestions({
  label,
  items,
  onChange,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-xs font-medium text-slate-700">{label}</legend>
      {items.map((item, index) => (
        <div key={index} className="flex gap-2">
          <Input
            aria-label={`Suggested question ${index + 1}`}
            maxLength={100}
            value={item}
            onChange={(event) =>
              onChange(items.map((entry, i) => (i === index ? event.target.value : entry)))
            }
          />
          <Button
            size="icon"
            variant="outline"
            aria-label={`Remove suggested question ${index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      {items.length < 6 ? (
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          onClick={() => onChange([...items, ""])}
        >
          <Plus className="h-3.5 w-3.5" /> Add question
        </Button>
      ) : null}
    </fieldset>
  );
}

export default function AssistantPage() {
  const { state } = useBuildX();
  const { data, error, saving, load, save } = useSiteContent();
  const [edited, setEdited] = useState<AssistantSettings | null>(null);
  const draft = edited ?? data?.assistant ?? null;
  const dirty = Boolean(
    edited && data && JSON.stringify(edited) !== JSON.stringify(data.assistant),
  );
  useUnsavedWarning(dirty);

  if (state.currentUser && state.currentUser.role !== "super_admin") {
    return (
      <EmptyState
        title="Super Admins only"
        description="Ask a Super Admin to change the assistant."
      />
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <EmptyState title="The assistant settings did not load" description={error} />
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!draft || !data) return <p className="text-sm text-slate-500">Loading the assistant</p>;
  const set = (patch: Partial<AssistantSettings>) => setEdited({ ...draft, ...patch });

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Chat Assistant"
        description="Decide who can use the chatbot, how many questions they get, and what it says."
        actions={
          <>
            {dirty ? (
              <Button variant="outline" disabled={saving} onClick={() => setEdited(null)}>
                Undo changes
              </Button>
            ) : null}
            <Button
              disabled={!dirty || saving}
              onClick={async () => {
                if (await save({ assistant: draft }, "Assistant saved.")) setEdited(null);
              }}
            >
              {saving ? "Saving" : dirty ? "Save changes" : "Saved"}
            </Button>
          </>
        }
      />
      <p className="text-sm text-slate-700">
        Today: <strong>{data.usage.guests}</strong> questions from visitors, and{" "}
        <strong>{data.usage.studentQuestions}</strong> from {data.usage.students} signed-in{" "}
        {data.usage.students === 1 ? "student" : "students"}.
      </p>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardContent className="space-y-5 p-5">
            <Toggle
              label="Visitors on the landing page"
              hint="People who are not signed in."
              checked={draft.guestsEnabled}
              onChange={(guestsEnabled) => set({ guestsEnabled })}
            />
            <NumberField
              label="Questions each visitor gets"
              min={1}
              max={20}
              value={draft.guestLimit}
              onChange={(guestLimit) => set({ guestLimit })}
              hint="In total, not per day. Counted for each browser."
            />
            <NumberField
              label="Most questions a day from all visitors together"
              min={1}
              max={20000}
              value={draft.guestDailyTotal}
              onChange={(guestDailyTotal) => set({ guestDailyTotal })}
              hint="A safety stop, so costs cannot run away."
            />
            <TextField
              label="Message when a visitor's questions are used"
              rows={3}
              max={300}
              value={draft.guestLimitMessage}
              onChange={(guestLimitMessage) => set({ guestLimitMessage })}
            />
            <Suggestions
              label="Suggested questions for visitors"
              items={draft.suggestions}
              onChange={(suggestions) => set({ suggestions })}
            />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-5 p-5">
              <Toggle
                label="Signed-in students"
                hint="Inside the student portal."
                checked={draft.studentsEnabled}
                onChange={(studentsEnabled) => set({ studentsEnabled })}
              />
              <NumberField
                label="Questions each student gets a day"
                min={1}
                max={500}
                value={draft.studentDailyLimit}
                onChange={(studentDailyLimit) => set({ studentDailyLimit })}
              />
              <TextField
                label="Message when the daily limit is reached"
                rows={2}
                max={300}
                value={draft.studentLimitMessage}
                onChange={(studentLimitMessage) => set({ studentLimitMessage })}
              />
              <Suggestions
                label="Suggested questions for students"
                items={draft.studentSuggestions}
                onChange={(studentSuggestions) => set({ studentSuggestions })}
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-5 p-5">
              <h2 className="text-base font-bold text-slate-900">What everyone sees</h2>
              <TextField
                label="Name"
                max={40}
                value={draft.name}
                onChange={(name) => set({ name })}
              />
              <TextField
                label="Greeting"
                rows={3}
                max={400}
                value={draft.welcome}
                onChange={(welcome) => set({ welcome })}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
