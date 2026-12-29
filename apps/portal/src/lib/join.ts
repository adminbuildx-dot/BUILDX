export type JoinRole = { code: string; title: string; summary: string };

export type JoinInput = {
  roleCode: string;
  fullName: string;
  email: string;
  phone: string;
  rollNumber: string;
  departmentCode: string;
  studyYear: string;
  skills: string;
  workUrl: string;
  motivation: string;
  consent: boolean;
  source: string;
};

export type JoinErrors = Partial<Record<keyof JoinInput, string>>;

export const MOTIVATION_MIN = 20;
export const MOTIVATION_MAX = 1000;

const text = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

/** Where the applicant came from, e.g. "cse-seminar" in /join/BX-WEB?from=cse-seminar. */
export function cleanSource(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function cleanJoinInput(raw: Record<string, unknown>): JoinInput {
  return {
    roleCode: text(raw.roleCode, 24).toUpperCase(),
    fullName: text(raw.fullName, 100),
    email: text(raw.email, 160).toLowerCase(),
    phone: text(raw.phone, 20).replace(/[\s-]/g, ""),
    rollNumber: text(raw.rollNumber, 20).toUpperCase(),
    departmentCode: text(raw.departmentCode, 20),
    studyYear: text(raw.studyYear, 1),
    skills: text(raw.skills, 300),
    workUrl: text(raw.workUrl, 300),
    motivation: text(raw.motivation, MOTIVATION_MAX),
    consent: raw.consent === true,
    source: cleanSource(raw.source),
  };
}

export function validateJoinInput(input: JoinInput): JoinErrors {
  const errors: JoinErrors = {};
  if (!input.roleCode) errors.roleCode = "Choose a role.";
  if (input.fullName.length < 2 || !/^[\p{L}\p{M} .'-]+$/u.test(input.fullName)) {
    errors.fullName = "Enter your full name, using letters only.";
  }
  if (!/^[a-z0-9._%+-]+@svce\.edu\.in$/.test(input.email)) {
    errors.email = "Use your college email ending in @svce.edu.in.";
  }
  if (!/^(\+?91)?[6-9]\d{9}$/.test(input.phone)) {
    errors.phone = "Enter a 10-digit Indian mobile number.";
  }
  if (!/^[A-Z0-9]{6,14}$/.test(input.rollNumber)) {
    errors.rollNumber = "Enter your college roll number, for example 24BF1A6601.";
  }
  if (input.studyYear && !/^[1-5]$/.test(input.studyYear)) errors.studyYear = "Choose your year.";
  if (input.workUrl) {
    try {
      if (!/^https?:$/.test(new URL(input.workUrl).protocol)) throw new Error("protocol");
    } catch {
      errors.workUrl = "Enter a full link starting with https://";
    }
  }
  if (input.motivation.length < MOTIVATION_MIN) {
    errors.motivation = `Write at least ${MOTIVATION_MIN} characters.`;
  }
  if (!input.consent) errors.consent = "Please agree so we can contact you about this application.";
  return errors;
}
