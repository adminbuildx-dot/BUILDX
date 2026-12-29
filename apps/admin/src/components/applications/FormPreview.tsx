"use client";

import type { JoinField } from "@/lib/join-fields";

const box =
  "h-9 w-full rounded-lg border border-[#cbd7e6] bg-white px-3 text-sm text-[#0b1026] placeholder:text-[#8492a8]";

function Question({ field }: { field: JoinField }) {
  const wide = ["textarea", "radio", "checkboxes", "yesno"].includes(field.type);
  const label = (
    <span className="text-sm font-medium">
      {field.label || <span className="text-[#52607a]">Question text</span>}
      {field.required ? <span className="ml-0.5 text-rose-600">*</span> : null}
    </span>
  );
  const help = field.help ? <span className="text-xs text-[#52607a]">{field.help}</span> : null;
  const options = field.type === "yesno" ? ["Yes", "No"] : field.options.filter(Boolean);

  if (["radio", "checkboxes", "yesno"].includes(field.type)) {
    return (
      <fieldset className={`grid gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
        <legend className="mb-1.5">{label}</legend>
        {help}
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {options.length === 0 ? (
            <span className="text-xs text-[#52607a]">Add choices to see them here</span>
          ) : null}
          {options.map((option, index) => (
            <label key={index} className="flex items-start gap-2 text-sm">
              <input
                type={field.type === "checkboxes" ? "checkbox" : "radio"}
                name={`preview-${field.id}`}
                className="mt-0.5 size-4 accent-[#0055f5]"
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <label className={`grid content-start gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      {field.type === "textarea" ? (
        <textarea rows={4} placeholder={field.placeholder} className={`${box} h-auto py-2`} />
      ) : field.type === "select" ? (
        <select className={box}>
          <option>Select</option>
          {options.map((option, index) => (
            <option key={index}>{option}</option>
          ))}
        </select>
      ) : (
        <input
          type={field.type === "date" ? "date" : "text"}
          placeholder={field.placeholder}
          className={box}
        />
      )}
      {help}
    </label>
  );
}

/** What applicants see, updated on every change. Nothing typed here is sent. */
export function FormPreview({
  code,
  title,
  summary,
  fields,
}: {
  code: string;
  title: string;
  summary: string;
  fields: JoinField[];
}) {
  return (
    <div className="space-y-5 rounded-xl border border-[#dbe4f0] bg-[#f3f7fc] p-5 text-[#0b1026] [color-scheme:light]">
      <div className="flex gap-3 rounded-lg border border-[#0055f5] bg-[#ebf3ff] p-3">
        <span className="mt-1 size-3.5 shrink-0 rounded-full border-4 border-[#0055f5] bg-white" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{title || "Role title"}</span>
            <span className="font-mono text-xs text-[#52607a]">{code || "BX-CODE"}</span>
          </p>
          {summary ? <p className="text-sm whitespace-pre-line text-[#52607a]">{summary}</p> : null}
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map((field) => (
          <Question key={field.id} field={field} />
        ))}
      </div>
      <p className="flex items-start gap-2.5 text-sm">
        <span className="mt-0.5 size-4 shrink-0 rounded border border-[#8492a8] bg-white" />
        BuildX staff may keep these details and contact me about this application.
      </p>
      <span className="inline-block rounded-lg bg-[#0055f5] px-6 py-2.5 text-sm font-semibold text-white">
        Send application
      </span>
    </div>
  );
}
