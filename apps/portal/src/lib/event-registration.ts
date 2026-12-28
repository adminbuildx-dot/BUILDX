/** Same registration always shows the same ticket code, on every screen. */
export function eventTicketCode(registrationId: string): string {
  return `BX-EVT-${registrationId.slice(0, 8).toUpperCase()}`;
}

/** Why a student cannot register right now, or null when registration is open. */
export function eventRegistrationBlock(
  event: {
    status: string | null;
    ends_at?: string | null;
    registration_starts_at?: string | null;
    registration_ends_at?: string | null;
  },
  nowMs: number,
): string | null {
  if (!["published", "ongoing"].includes(String(event.status ?? "").toLowerCase())) {
    return "This event is not open for registration.";
  }
  const at = (value?: string | null) => (value ? Date.parse(value) : Number.NaN);
  if (at(event.registration_starts_at) > nowMs) return "Registration has not opened yet.";
  if (at(event.registration_ends_at) < nowMs) return "Registration for this event has closed.";
  if (at(event.ends_at) < nowMs) return "This event has already ended.";
  return null;
}
