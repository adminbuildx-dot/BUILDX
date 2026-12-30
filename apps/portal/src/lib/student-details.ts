import { STUDY_YEAR_OPTIONS, validateRollNumber } from "./auth-config";

/** What every student gives once before using the portal. */
export type StudentDetails = { rollNumber: string; departmentCode: string; studyYear: string };
export type StudentDetailErrors = Partial<Record<keyof StudentDetails, string>>;

type ProfileRow = {
  role?: string | null;
  roll_number?: string | null;
  department_code?: string | null;
  study_year?: number | null;
};

export const DETAILS_NEEDED_MESSAGE =
  "Add your roll number, department and year first. Reload the page to continue.";
export const ROLL_NUMBER_TAKEN_MESSAGE =
  "Another account uses this roll number. Check it, or write to contact@buildxsvce.me.";

export function readDetails(profile: ProfileRow): StudentDetails {
  return {
    rollNumber: (profile.roll_number ?? "").trim(),
    departmentCode: (profile.department_code ?? "").trim(),
    studyYear: profile.study_year ? String(profile.study_year) : "",
  };
}

/** Staff accounts are never asked; only students need these. */
export function needsDetails(profile: ProfileRow): boolean {
  if ((profile.role || "student") !== "student") return false;
  return Object.values(readDetails(profile)).some((value) => !value);
}

export function isStudyYear(value: unknown): boolean {
  return STUDY_YEAR_OPTIONS.some((year) => String(year.value) === String(value));
}

export function checkDetails(details: StudentDetails): StudentDetailErrors {
  const errors: StudentDetailErrors = {};
  const roll = validateRollNumber(details.rollNumber);
  if (roll) errors.rollNumber = roll;
  else if (!/\d/.test(details.rollNumber)) errors.rollNumber = "Enter your full roll number.";
  if (!details.departmentCode.trim()) errors.departmentCode = "Choose your department.";
  if (!isStudyYear(details.studyYear)) errors.studyYear = "Choose your year.";
  return errors;
}

/** The academic year starts in June, so a first year in December finishes four summers later. */
export function graduationYear(studyYear: number, today = new Date()): number {
  const startedIn = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1;
  return startedIn + Math.max(1, 5 - studyYear);
}
