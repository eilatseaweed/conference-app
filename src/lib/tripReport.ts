import { byTopic, contacts } from "./captures";
import { eventsOn, tripDays } from "./schedule";
import type { Capture, ConfEvent, Conference } from "./types";

/** The short report on the trip's professional activity. Attached to the expense report, and saved with it. */
export type TripReport = {
  dates: string;
  activity: string;
  contacts: string;
  conclusions: string;
  /** A finished report uploaded as a PDF replaces the written one. */
  fileId: string | null;
};

const numeric = (iso: string) => iso.split("-").reverse().join("/");

export function draftTripReport(c: Conference, events: ConfEvent[]): TripReport {
  const own = events.filter((e) => e.kind !== "deadline" && e.kind !== "social");
  const lines = tripDays(c, own.filter((e) => e.kind === "travel")).flatMap((day) => {
    const titles = eventsOn(day, own).map((e) => (e.kind === "my_talk" ? `הצגה שלי: ${e.title}` : e.title));
    return titles.length ? [`${numeric(day)}: ${titles.join("; ")}`] : [];
  });
  const conference = `${numeric(c.start_date)} עד ${numeric(c.end_date)}: השתתפות בכנס ${c.name}`;
  return { dates: [conference, ...lines].join("\n"), activity: "", contacts: "", conclusions: "", fileId: null };
}

const append = (text: string, more: string) => [text.trim(), more].filter(Boolean).join("\n\n");

/** Adds the documented talks and posters, and the people met, as text to edit. */
export function addCaptures(report: TripReport, captures: Capture[]): TripReport {
  const activity = byTopic(captures).map(({ topic, items }) =>
    [`${topic}:`, ...items.map((c) => `• ${[c.title, c.people].filter(Boolean).join(", ")}${c.notes.trim() ? `. ${c.notes.trim()}` : ""}`)].join("\n"));
  const people = contacts(captures).map((p) => `• ${[p.people, p.affiliation, p.email].filter(Boolean).join(", ")}`);
  return { ...report, activity: append(report.activity, activity.join("\n\n")), contacts: append(report.contacts, people.join("\n")) };
}

export const addText = (report: TripReport, text: string): TripReport => ({ ...report, activity: append(report.activity, text) });
export const isWritten = (r: TripReport | undefined): r is TripReport =>
  !!r && [r.dates, r.activity, r.contacts, r.conclusions].some((text) => text.trim() !== "");
