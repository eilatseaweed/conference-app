import { dateRange, today } from "./dates";
import type { Capture, ConfEvent, Conference } from "./types";

/** The person's own text in the conference diary. The talks, photos and contacts come from the documentation itself. */
export type Diary = { days: Record<string, string>; information: string; studies: string; next: string };
export const emptyDiary = (): Diary => ({ days: {}, information: "", studies: "", next: "" });

/** Each day of the conference so far, and any other day with something in it, with its talks in schedule order. */
export function diaryDays(conference: Conference, captures: Capture[], events: ConfEvent[], diary: Diary, now = today()) {
  const last = conference.end_date < now ? conference.end_date : now;
  const days = new Set([
    ...dateRange(conference.start_date, last),
    ...captures.map((c) => c.date),
    ...Object.keys(diary.days).filter((day) => diary.days[day]!.trim()),
  ]);
  const time = (c: Capture) => events.find((e) => e.id === c.event_id)?.start_time ?? "99";
  return [...days].sort().map((day) => ({
    day, items: captures.filter((c) => c.date === day).sort((a, b) => time(a).localeCompare(time(b))),
  }));
}

/** Adds the lines that are not there yet, so it can be repeated after documenting more. */
export function addLines(text: string, lines: string[]): string {
  const missing = lines.filter((line) => !text.includes(line));
  return missing.length ? [text.trimEnd(), ...missing].filter(Boolean).join("\n") : text;
}

/** Gathers what was marked important and the ideas written along the way into the closing part. */
export function gather(diary: Diary, captures: Capture[]): Diary {
  const named = (c: Capture) => [c.title, c.people].filter(Boolean).join(", ");
  return {
    ...diary,
    studies: addLines(diary.studies, captures.filter((c) => c.important && c.kind !== "conversation").map((c) => `• ${named(c)}`)),
    next: addLines(diary.next, captures.filter((c) => c.ideas?.trim()).map((c) => `• ${c.ideas!.trim()} (${c.title})`)),
  };
}
