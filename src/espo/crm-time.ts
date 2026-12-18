// The demo runs on UTC (system time zone UTC, user preference blank), so every conversion here
// is UTC-based: what the agent types is exactly what the CRM stores and shows.

const pad = (value: number): string => String(value).padStart(2, '0');

/** `MM/DD/YYYY`, the demo's date format. */
export function toFormDate(instant: Date): string {
  return `${pad(instant.getUTCMonth() + 1)}/${pad(instant.getUTCDate())}/${String(instant.getUTCFullYear())}`;
}

/** `HH:mm`, the demo's time format. */
export function toFormTime(instant: Date): string {
  return `${pad(instant.getUTCHours())}:${pad(instant.getUTCMinutes())}`;
}

/** `YYYY-MM-DD`, used in calendar routes. */
export function toIsoDay(instant: Date): string {
  return instant.toISOString().slice(0, 10);
}

/** The time range a calendar entry shows, e.g. `15:00 – 15:15`. */
export function toCalendarLabel(start: Date, end: Date): string {
  return `${toFormTime(start)} – ${toFormTime(end)}`;
}

const FORM_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const FORM_TIME = /^(\d{2}):(\d{2})$/;

/** Parses the form's `MM/DD/YYYY` and `HH:mm` (UTC); undefined if either isn't in that form. */
export function fromFormDateTime(date: string, time: string): Date | undefined {
  const d = FORM_DATE.exec(date);
  const t = FORM_TIME.exec(time);
  if (d === null || t === null) return undefined;
  const instant = new Date(
    `${String(d[3])}-${String(d[1])}-${String(d[2])}T${String(t[1])}:${String(t[2])}:00Z`,
  );
  return Number.isNaN(instant.getTime()) ? undefined : instant;
}

const API_DATE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/** Parses the API's `YYYY-MM-DD HH:mm:ss` (always UTC); undefined if it isn't in that form. */
export function fromApiDateTime(value: string): Date | undefined {
  if (!API_DATE_TIME.test(value)) return undefined;
  const instant = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(instant.getTime()) ? undefined : instant;
}
