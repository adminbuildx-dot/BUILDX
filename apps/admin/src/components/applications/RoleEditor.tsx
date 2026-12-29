"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Lock, Plus, Trash2, X } from "lucide-react";
import { FormPreview } from "@/components/applications/FormPreview";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Input, Label, Textarea } from "@/components/ui/input-primitives";
import { useBuildX } from "@/context/BuildXContext";
import { suggestRoleCode, type JoinRoleRecord } from "@/lib/applications";
import { istDate, istToUtcIso } from "@/lib/ist";
import {
  FIELD_TYPES,
  MAX_FIELDS,
  MAX_OPTIONS,
  defaultFields,
  hasOptions,
  isLockedField,
  readFields,
  type FieldType,
  type JoinField,
} from "@/lib/join-fields";

const selectClass =
  "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-[var(--bx-accent)]/40";

type Draft = {
  title: string;
  code: string;
  summary: string;
  closesOn: string;
  isOpen: boolean;
  fields: JoinField[];
};

const newField = (type: FieldType = "text"): JoinField => ({
  id: `q-${crypto.randomUUID().slice(0, 8)}`,
  type,
  label: "",
  help: "",
  placeholder: "",
  required: false,
  options: hasOptions(type) ? ["", ""] : [],
});

function FieldEditor({
  field,
  index,
  count,
  onChange,
  onMove,
  onCopy,
  onRemove,
}: {
  field: JoinField;
  index: number;
  count: number;
  onChange: (patch: Partial<JoinField>) => void;
  onMove: (by: -1 | 1) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const locked = isLockedField(field.id);
  const id = `f-${field.id}`;
  const name = field.label || `question ${index + 1}`;
  const setOption = (at: number, value: string) =>
    onChange({ options: field.options.map((option, i) => (i === at ? value : option)) });

  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">Question {index + 1}</p>
        <div className="flex items-center gap-1.5">
          <Button
            size="icon"
            variant="outline"
            aria-label={`Move ${name} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label={`Move ${name} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          {locked ? null : (
            <>
              <Button
                size="icon"
                variant="outline"
                aria-label={`Copy ${name}`}
                disabled={count >= MAX_FIELDS}
                onClick={onCopy}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="outline"
                aria-label={`Remove ${name}`}
                onClick={onRemove}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-label`}>Question</Label>
          <Input
            id={`${id}-label`}
            maxLength={160}
            value={field.label}
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-type`}>Answer type</Label>
          {locked ? (
            <p className="flex h-9 items-center gap-1.5 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5" /> Always asked
            </p>
          ) : (
            <select
              id={`${id}-type`}
              className={selectClass}
              value={field.type}
              onChange={(event) => {
                const type = event.target.value as FieldType;
                onChange({
                  type,
                  options:
                    hasOptions(type) && field.options.length === 0 ? ["", ""] : field.options,
                });
              }}
            >
              {FIELD_TYPES.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {hasOptions(field.type) ? (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-xs font-medium text-slate-700">Choices</legend>
          {field.options.map((option, at) => (
            <div key={at} className="flex items-center gap-2">
              <Input
                aria-label={`Choice ${at + 1} for ${name}`}
                maxLength={120}
                placeholder={`Choice ${at + 1}`}
                value={option}
                onChange={(event) => setOption(at, event.target.value)}
              />
              <Button
                size="icon"
                variant="outline"
                aria-label={`Remove choice ${option || at + 1}`}
                onClick={() => onChange({ options: field.options.filter((_, i) => i !== at) })}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={field.options.length >= MAX_OPTIONS}
            onClick={() => onChange({ options: [...field.options, ""] })}
          >
            <Plus className="h-3.5 w-3.5" /> Add choice
          </Button>
        </fieldset>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-help`}>Help text (optional)</Label>
          <Input
            id={`${id}-help`}
            maxLength={300}
            value={field.help}
            onChange={(event) => onChange({ help: event.target.value })}
          />
        </div>
        {["text", "textarea", "number", "url", "tel", "email"].includes(field.type) ? (
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-example`}>Example inside the box (optional)</Label>
            <Input
              id={`${id}-example`}
              maxLength={120}
              value={field.placeholder}
              onChange={(event) => onChange({ placeholder: event.target.value })}
            />
          </div>
        ) : null}
      </div>

      {locked ? null : (
        <label className="flex w-fit items-center gap-2.5 text-xs text-slate-700">
          <Switch
            checked={field.required}
            onCheckedChange={(required) => onChange({ required })}
            aria-label={`${name} must be answered`}
          />
          Must be answered
        </label>
      )}
    </li>
  );
}

export function RoleEditor({
  role,
  roles,
  applicants,
  busy,
  onSave,
  onDelete,
  onClose,
}: {
  role: JoinRoleRecord | null;
  roles: JoinRoleRecord[];
  applicants: number;
  busy: boolean;
  onSave: (payload: object) => Promise<boolean>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const { state, showToast } = useBuildX();
  const standard = () => defaultFields(state.departments);
  const [initial] = useState<Draft>(() => ({
    title: role?.title ?? "",
    code: role?.code ?? "",
    summary: role?.summary ?? "",
    closesOn: role?.closesAt ? istDate(role.closesAt) : "",
    isOpen: role?.isOpen ?? true,
    fields: role?.fields ?? standard(),
  }));
  const [draft, setDraft] = useState(initial);
  const [codeEdited, setCodeEdited] = useState(Boolean(role));
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const codeFixed = Boolean(role) && applicants > 0;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const setFields = (change: (fields: JoinField[]) => JoinField[]) =>
    setDraft((current) => ({ ...current, fields: change(current.fields) }));
  const close = () => {
    if (!dirty || window.confirm("Leave without saving your changes?")) onClose();
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const checked = readFields(draft.fields);
    if (!checked.ok) {
      showToast(checked.error, "error");
      return;
    }
    if (
      role &&
      role.code !== draft.code.trim().toUpperCase() &&
      !window.confirm(
        `Change the code? Links and QR codes already shared with ${role.code} will stop working.`,
      )
    ) {
      return;
    }
    await onSave({
      type: "role",
      id: role?.id,
      title: draft.title,
      code: draft.code,
      summary: draft.summary,
      isOpen: draft.isOpen,
      closesAt: draft.closesOn ? istToUtcIso(draft.closesOn, "23:59") : null,
      fields: checked.fields,
    });
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="sticky top-[109px] z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 px-1 py-3 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <Button size="icon" variant="outline" aria-label="Back to roles" onClick={close}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="font-display truncate text-lg font-bold text-slate-900">
            {role ? `Edit ${role.title}` : "New role"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {role && applicants === 0 ? (
            <Button
              variant="outline"
              className="text-rose-700"
              disabled={busy}
              onClick={() => void onDelete()}
            >
              Delete role
            </Button>
          ) : null}
          <Button type="submit" disabled={busy || (Boolean(role) && !dirty)}>
            {busy ? "Saving" : role ? (dirty ? "Save changes" : "Saved") : "Create role"}
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-5">
              <h2 className="text-base font-bold text-slate-900">Role details</h2>
              <div className="space-y-1.5">
                <Label htmlFor="role-title">Title</Label>
                <Input
                  id="role-title"
                  required
                  minLength={3}
                  maxLength={80}
                  placeholder="Web Developer"
                  value={draft.title}
                  onChange={(event) =>
                    set({
                      title: event.target.value,
                      ...(codeEdited ? {} : { code: suggestRoleCode(event.target.value) }),
                    })
                  }
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="role-code">Code</Label>
                  <Input
                    id="role-code"
                    required
                    disabled={codeFixed}
                    placeholder="BX-WEB"
                    className="font-mono uppercase"
                    value={draft.code}
                    onChange={(event) => {
                      setCodeEdited(true);
                      set({ code: event.target.value.toUpperCase() });
                    }}
                  />
                  <p className="text-xs text-slate-500">
                    {codeFixed
                      ? "Fixed, because people have applied with it."
                      : "Used in the link and QR code."}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role-closes">Last day to apply (optional)</Label>
                  <Input
                    id="role-closes"
                    type="date"
                    value={draft.closesOn}
                    onChange={(event) => set({ closesOn: event.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="role-summary">Description</Label>
                <Textarea
                  id="role-summary"
                  rows={3}
                  maxLength={1200}
                  placeholder="What they will do, and what helps them do it well."
                  value={draft.summary}
                  onChange={(event) => set({ summary: event.target.value })}
                />
              </div>
              <label className="flex w-fit items-center gap-2.5 text-xs text-slate-700">
                <Switch
                  checked={draft.isOpen}
                  onCheckedChange={(isOpen) => set({ isOpen })}
                  aria-label="Open for applications"
                />
                Open for applications
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 p-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Questions ({draft.fields.length})
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Name, mobile, email and roll number are always asked, because they keep it to
                    one application per student.
                  </p>
                </div>
                <select
                  aria-label="Start from another form"
                  className={`${selectClass} max-w-52`}
                  value=""
                  onChange={(event) => {
                    const source = roles.find((item) => item.id === event.target.value);
                    if (
                      window.confirm("Replace all the questions here? Your other details stay.")
                    ) {
                      set({ fields: source?.fields ?? standard() });
                    }
                  }}
                >
                  <option value="" disabled>
                    Start from
                  </option>
                  <option value="standard">Standard form</option>
                  {roles
                    .filter((item) => item.id !== role?.id && item.fields)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                </select>
              </div>
              <ol className="divide-y divide-slate-100">
                {draft.fields.map((field, index) => (
                  <FieldEditor
                    key={field.id}
                    field={field}
                    index={index}
                    count={draft.fields.length}
                    onChange={(patch) =>
                      setFields((fields) =>
                        fields.map((item) => (item.id === field.id ? { ...item, ...patch } : item)),
                      )
                    }
                    onMove={(by) =>
                      setFields((fields) => {
                        const next = [...fields];
                        const [item] = next.splice(index, 1);
                        next.splice(index + by, 0, item);
                        return next;
                      })
                    }
                    onCopy={() =>
                      setFields((fields) => {
                        const next = [...fields];
                        next.splice(index + 1, 0, { ...field, id: newField().id });
                        return next;
                      })
                    }
                    onRemove={() =>
                      setFields((fields) => fields.filter((item) => item.id !== field.id))
                    }
                  />
                ))}
              </ol>
              <div className="border-t border-slate-100 p-5">
                <p className="mb-2 text-xs font-medium text-slate-700">Add a question</p>
                <div className="flex flex-wrap gap-2">
                  {FIELD_TYPES.map((type) => (
                    <Button
                      key={type.id}
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      disabled={draft.fields.length >= MAX_FIELDS}
                      onClick={() => setFields((fields) => [...fields, newField(type.id)])}
                    >
                      <Plus className="h-3.5 w-3.5" /> {type.label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-2 xl:sticky xl:top-[190px] xl:max-h-[calc(100svh-206px)] xl:overflow-y-auto xl:pr-1">
          <h2 className="text-base font-bold text-slate-900">Live preview</h2>
          <p className="text-xs text-slate-600">
            What applicants will see. Your changes go live when you save.
          </p>
          <FormPreview
            code={draft.code}
            title={draft.title}
            summary={draft.summary}
            fields={draft.fields}
          />
        </div>
      </div>
    </form>
  );
}
