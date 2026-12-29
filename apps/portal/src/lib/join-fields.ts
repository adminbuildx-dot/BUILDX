/**
 * The questions on a role's application form. Staff edit them in the admin console, and the
 * student portal shows and checks them. Both apps carry an identical copy; a test compares them.
 */
export const FIELD_TYPES = [
  { id: "text", label: "Short answer" },
  { id: "textarea", label: "Long answer" },
  { id: "select", label: "Dropdown" },
  { id: "radio", label: "Choose one" },
  { id: "checkboxes", label: "Choose several" },
  { id: "yesno", label: "Yes or no" },
  { id: "number", label: "Number" },
  { id: "date", label: "Date" },
  { id: "url", label: "Link" },
] as const;

export type FieldType = (typeof FIELD_TYPES)[number]["id"] | "email" | "tel";

export type JoinField = {
  id: string;
  type: FieldType;
  label: string;
  help: string;
  placeholder: string;
  required: boolean;
  options: string[];
};

export type JoinValues = Record<string, string | string[]>;
export type JoinAnswer = { id: string; label: string; value: string };

export const MAX_FIELDS = 30;
export const MAX_OPTIONS = 40;

/** Needed to allow one application per student and to reply, so they cannot be removed. */
export const LOCKED_FIELD_IDS = ["fullName", "phone", "email", "rollNumber"] as const;
export const isLockedField = (id: string) => (LOCKED_FIELD_IDS as readonly string[]).includes(id);
export const hasOptions = (type: FieldType) => ["select", "radio", "checkboxes"].includes(type);

const LOCKED_TYPES: Record<string, FieldType> = {
  fullName: "text",
  phone: "tel",
  email: "email",
  rollNumber: "text",
};

/** Departments left off the form. CSM already covers AI and ML. */
const HIDDEN_DEPARTMENTS = ["AI&ML"];

const field = (
  id: string,
  type: FieldType,
  label: string,
  extra: Partial<JoinField> = {},
): JoinField => ({
  id,
  type,
  label,
  help: "",
  placeholder: "",
  required: false,
  options: [],
  ...extra,
});

/** The standard form, used until a role gets its own. */
export function defaultFields(departments: { code: string; name: string }[]): JoinField[] {
  return [
    field("fullName", "text", "Full name", { required: true }),
    field("phone", "tel", "Mobile number", { required: true }),
    field("email", "email", "College email", { required: true, placeholder: "you@svce.edu.in" }),
    field("rollNumber", "text", "Roll number", { required: true }),
    field("department", "select", "Department", {
      options: [
        ...departments
          .filter((item) => !HIDDEN_DEPARTMENTS.includes(item.code))
          .map((item) => `${item.code} · ${item.name}`),
        "Other",
      ],
    }),
    field("year", "select", "Year", {
      options: ["1st year", "2nd year", "3rd year", "4th year", "Graduate"],
    }),
    field("skills", "text", "Skills or tools you use", {
      placeholder: "React, Figma, public speaking",
    }),
    field("work", "url", "Link to your work", { placeholder: "https://github.com/you" }),
    field("motivation", "textarea", "Why do you want to join?", { required: true }),
  ];
}

const clean = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

/** Checks a form before it is saved. The locked questions are put back if they are missing. */
export function readFields(
  raw: unknown,
): { ok: true; fields: JoinField[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: "The form could not be read." };
  if (raw.length > MAX_FIELDS) return { ok: false, error: `Use up to ${MAX_FIELDS} questions.` };
  const fields: JoinField[] = [];
  const seen = new Set<string>();
  for (const item of raw as Partial<JoinField>[]) {
    const id = clean(item?.id, 40).replace(/[^a-zA-Z0-9-]/g, "");
    if (!id || seen.has(id)) return { ok: false, error: "Two questions have the same identity." };
    seen.add(id);
    const label = clean(item.label, 160);
    if (!label) return { ok: false, error: "Every question needs text." };
    const type = LOCKED_TYPES[id] ?? FIELD_TYPES.find((known) => known.id === item.type)?.id;
    if (!type) return { ok: false, error: `Choose an answer type for "${label}".` };
    const options = hasOptions(type)
      ? [
          ...new Set(
            (Array.isArray(item.options) ? item.options : [])
              .map((option) => clean(option, 120))
              .filter(Boolean),
          ),
        ]
      : [];
    if (options.length > MAX_OPTIONS) {
      return { ok: false, error: `"${label}" can have up to ${MAX_OPTIONS} choices.` };
    }
    if (hasOptions(type) && options.length < 2) {
      return { ok: false, error: `Add at least two choices to "${label}".` };
    }
    fields.push({
      id,
      type,
      label,
      help: clean(item.help, 300),
      placeholder: clean(item.placeholder, 120),
      required: isLockedField(id) || item.required === true,
      options,
    });
  }
  const missing = defaultFields([]).filter((item) => isLockedField(item.id) && !seen.has(item.id));
  return { ok: true, fields: [...missing, ...fields] };
}

/** Keeps only answers to questions on the form, in a safe shape. */
export function cleanValues(fields: JoinField[], raw: unknown): JoinValues {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const values: JoinValues = {};
  for (const item of fields) {
    const value = input[item.id];
    if (item.type === "checkboxes") {
      const chosen = Array.isArray(value) ? value.map((entry) => clean(entry, 120)) : [];
      values[item.id] = item.options.filter((option) => chosen.includes(option));
    } else {
      const text = clean(
        typeof value === "string" ? value : "",
        item.type === "textarea" ? 2000 : 300,
      );
      values[item.id] =
        item.id === "email"
          ? text.toLowerCase()
          : item.id === "rollNumber"
            ? text.toUpperCase()
            : item.id === "phone"
              ? text.replace(/[\s-]/g, "")
              : text;
    }
  }
  return values;
}

function checkValue(item: JoinField, value: string | string[]): string | undefined {
  if (item.id === "fullName") {
    return typeof value === "string" && /^[\p{L}\p{M} .'-]{2,100}$/u.test(value)
      ? undefined
      : "Enter your full name, using letters only.";
  }
  if (item.id === "email") {
    return /^[a-z0-9._%+-]{1,140}@svce\.edu\.in$/.test(String(value))
      ? undefined
      : "Use your college email ending in @svce.edu.in.";
  }
  if (item.id === "phone") {
    return /^(\+?91)?[6-9]\d{9}$/.test(String(value))
      ? undefined
      : "Enter a 10-digit Indian mobile number.";
  }
  if (item.id === "rollNumber") {
    return /^[A-Z0-9]{6,14}$/.test(String(value))
      ? undefined
      : "Enter your college roll number, for example 24BF1A6601.";
  }
  if (value.length === 0) {
    if (!item.required) return undefined;
    return hasOptions(item.type) || item.type === "yesno" || item.type === "date"
      ? "Please choose an answer."
      : "Please answer this question.";
  }
  if (typeof value !== "string") return undefined;
  if ((item.type === "select" || item.type === "radio") && !item.options.includes(value)) {
    return "Choose one of the answers.";
  }
  if (item.type === "yesno" && !["Yes", "No"].includes(value)) return "Choose yes or no.";
  if (item.type === "number" && !/^-?\d{1,12}(\.\d{1,4})?$/.test(value)) return "Enter a number.";
  if (item.type === "date" && Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    return "Enter a valid date.";
  }
  if (item.type === "url") {
    try {
      if (!/^https?:$/.test(new URL(value).protocol)) throw new Error("protocol");
    } catch {
      return "Enter a full link starting with https://";
    }
  }
  return undefined;
}

export function checkValues(fields: JoinField[], values: JoinValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const item of fields) {
    const error = checkValue(item, values[item.id] ?? "");
    if (error) errors[item.id] = error;
  }
  return errors;
}

/** Everything except the locked questions, with the question as the applicant saw it. */
export function toAnswers(fields: JoinField[], values: JoinValues): JoinAnswer[] {
  return fields
    .filter((item) => !isLockedField(item.id) && (values[item.id] ?? "").length > 0)
    .map((item) => {
      const value = values[item.id]!;
      return {
        id: item.id,
        label: item.label,
        value: typeof value === "string" ? value : value.join(", "),
      };
    });
}
