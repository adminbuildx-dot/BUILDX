import { formatCsv } from "@/lib/analytics";
import type { JoinAnswer, JoinField } from "@/lib/join-fields";

export const APPLICATION_STAGES = [
  { id: "new", label: "New" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "interview", label: "Interview" },
  { id: "selected", label: "Selected" },
  { id: "not_selected", label: "Not selected" },
] as const;

export type ApplicationStage = (typeof APPLICATION_STAGES)[number]["id"];

export interface JoinRoleRecord {
  id: string;
  code: string;
  title: string;
  summary: string;
  isOpen: boolean;
  /** Null means the standard form. */
  fields: JoinField[] | null;
  closesAt: string | null;
  createdAt: string;
}

export interface JoinApplicationRecord {
  id: string;
  reference: string;
  roleId: string;
  roleCode: string;
  roleTitle: string;
  fullName: string;
  email: string;
  phone: string;
  rollNumber: string;
  departmentCode: string;
  studyYear: number | null;
  answers: JoinAnswer[];
  source: string;
  stage: ApplicationStage;
  staffNotes: string;
  /** Whether the applicant opened the email and confirmed the application is theirs. */
  emailState: "Confirmed" | "Not confirmed" | "Email not sent";
  createdAt: string;
}

export const ROLE_CODE_PATTERN = /^BX-[A-Z0-9]{2,12}(-[A-Z0-9]{1,6})?$/;

export function stageLabel(stage: string): string {
  return APPLICATION_STAGES.find((item) => item.id === stage)?.label ?? stage;
}

export function isApplicationStage(value: unknown): value is ApplicationStage {
  return APPLICATION_STAGES.some((item) => item.id === value);
}

/** "Web Developer" -> "BX-WEB" */
export function suggestRoleCode(title: string): string {
  const word = title.toUpperCase().match(/[A-Z0-9]{2,}/)?.[0] ?? "";
  return word ? `BX-${word.slice(0, 6)}` : "";
}

export function joinLink(code: string, source: string): string {
  const from = source
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `https://www.buildxsvce.me/join${code ? `/${code}` : ""}${from ? `?from=${from}` : ""}`;
}

export function applicationsCsv(rows: JoinApplicationRecord[]): string {
  // One column per question. Roles that ask the same question share a column.
  const questions = [...new Set(rows.flatMap((row) => row.answers.map((item) => item.label)))];
  const header = [
    "Reference",
    "Applied at",
    "Role code",
    "Role",
    "Stage",
    "Name",
    "Email",
    "Email confirmed",
    "Phone",
    "Roll number",
    ...questions,
    "Source",
    "Staff notes",
  ];
  const lines = rows.map((row) => [
    row.reference,
    row.createdAt,
    row.roleCode,
    row.roleTitle,
    stageLabel(row.stage),
    row.fullName,
    row.email,
    row.emailState,
    row.phone,
    row.rollNumber,
    ...questions.map((label) => row.answers.find((item) => item.label === label)?.value ?? ""),
    row.source,
    row.staffNotes,
  ]);
  return `\uFEFF${formatCsv(header, lines)}`;
}
