/** The campus runs on Indian Standard Time; the database stores UTC. India has no daylight saving. */
const IST_OFFSET_MS = 5.5 * 3600_000;

/** Reads a stored timestamp as IST wall-clock text: "YYYY-MM-DDTHH:mm:ss.sssZ" with IST digits. */
function toIstDigits(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso : new Date(ms + IST_OFFSET_MS).toISOString();
}

export function istDate(iso: string): string {
  return toIstDigits(iso).slice(0, 10);
}

export function istTime(iso: string): string {
  return toIstDigits(iso).slice(11, 16);
}

/** Turns a date and time typed by staff (IST) into the UTC timestamp to store. */
export function istToUtcIso(dateStr: string, timeStr: string): string {
  const parsed = new Date(`${dateStr.slice(0, 10)}T${timeStr.slice(0, 5)}:00+05:30`);
  if (Number.isNaN(parsed.getTime())) throw new Error("Enter a valid date and time.");
  return parsed.toISOString();
}
