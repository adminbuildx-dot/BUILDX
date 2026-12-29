"use client";

import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import type { JoinField } from "@/lib/join-fields";

const selectClass =
  "border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-danger h-9 w-full rounded-lg border px-3 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm";

const AUTOCOMPLETE: Record<string, string> = { fullName: "name", email: "email", phone: "tel" };

export function JoinFieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: JoinField;
  value: string | string[];
  error?: string;
  onChange: (value: string | string[]) => void;
}) {
  const id = `join-${field.id}`;
  const text = typeof value === "string" ? value : "";

  if (field.type === "radio" || field.type === "checkboxes" || field.type === "yesno") {
    const many = field.type === "checkboxes";
    const chosen = Array.isArray(value) ? value : [];
    const options = field.type === "yesno" ? ["Yes", "No"] : field.options;
    return (
      <fieldset
        className="grid gap-2 sm:col-span-2"
        aria-describedby={error ? `${id}-e` : undefined}
      >
        <legend className="text-sm leading-none font-medium">
          {field.label}
          {field.required ? <span className="text-danger ml-0.5">*</span> : null}
        </legend>
        {field.help ? <p className="text-muted-foreground text-xs">{field.help}</p> : null}
        <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2.5">
          {options.map((option) => (
            <label key={option} className="flex items-start gap-2 text-sm">
              <input
                type={many ? "checkbox" : "radio"}
                name={field.id}
                checked={many ? chosen.includes(option) : text === option}
                onChange={(event) =>
                  onChange(
                    many
                      ? event.target.checked
                        ? [...chosen, option]
                        : chosen.filter((item) => item !== option)
                      : option,
                  )
                }
                className="accent-primary mt-0.5 size-4"
              />
              {option}
            </label>
          ))}
        </div>
        {error ? (
          <p id={`${id}-e`} role="alert" className="text-danger text-xs font-medium">
            {error}
          </p>
        ) : null}
      </fieldset>
    );
  }

  const shared = {
    name: field.id,
    value: text,
    placeholder: field.placeholder || undefined,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
    ) => onChange(event.target.value),
  };
  return (
    <FormField
      id={id}
      label={field.label}
      required={field.required}
      error={error}
      description={field.help || undefined}
      className={field.type === "textarea" ? "sm:col-span-2" : "content-start"}
    >
      {field.type === "textarea" ? (
        <Textarea {...shared} rows={5} maxLength={2000} />
      ) : field.type === "select" ? (
        <select {...shared} className={selectClass}>
          <option value="">Select</option>
          {field.options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <Input
          {...shared}
          type={field.type === "number" ? "text" : field.type}
          inputMode={field.type === "number" ? "decimal" : undefined}
          autoComplete={AUTOCOMPLETE[field.id] ?? "off"}
          maxLength={300}
        />
      )}
    </FormField>
  );
}
