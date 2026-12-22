import { addDays, dateRange } from "./dates";
import type { ConfEvent, Conference } from "./types";

/** Events touching a day, with untimed ones first and then by start time. */
export function eventsOn(day: string, events: ConfEvent[]): ConfEvent[] {
  return events
    .filter((e) => e.date <= day && (e.end_date ?? e.date) >= day)
    .sort((a, b) => timeOn(day, a).localeCompare(timeOn(day, b)));
}
const timeOn = (day: string, e: ConfEvent) => (e.date === day ? (e.start_time ?? "") : "");

/** The days of the trip: the conference itself, widened by travel and nearby events. */
export function tripDays(conference: Conference, events: ConfEvent[]): string[] {
  const near = events.filter(
    (e) =>
      e.kind !== "deadline" &&
      e.date >= addDays(conference.start_date, -30) &&
      (e.end_date ?? e.date) <= addDays(conference.end_date, 30),
  );
  const start = [conference.start_date, ...near.map((e) => e.date)].sort()[0]!;
  const end = [conference.end_date, ...near.map((e) => e.end_date ?? e.date)].sort().at(-1)!;
  return dateRange(start, end);
}

/** Only web links may be opened from the app. */
export function safeUrl(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
