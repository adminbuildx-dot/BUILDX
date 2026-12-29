import type { JoinField } from "./join-fields";

export type JoinRole = { code: string; title: string; summary: string; fields: JoinField[] };

/** Where the applicant came from, e.g. "cse-seminar" in /join/BX-WEB?from=cse-seminar. */
export function cleanSource(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export const CONSENT_ERROR = "Please agree so we can contact you about this application.";
