import { today } from "./dates";
import type { Capture, Conference, Draft } from "./types";

export function emptyCapture(conference: Conference): Draft<Capture> {
  const now = today();
  const date = now >= conference.start_date && now <= conference.end_date ? now : conference.start_date;
  return { conference_id: conference.id, kind: "talk", title: "", date, topic: "", people: "", affiliation: "", email: "", link: "", notes: "", important: false };
}

export const NO_TOPIC = "ללא נושא";

/** Groups by topic, largest first, with unsorted items last. */
export function byTopic(captures: Capture[]): { topic: string; items: Capture[] }[] {
  const groups = new Map<string, { topic: string; items: Capture[] }>();
  for (const capture of captures) {
    const topic = capture.topic.trim() || NO_TOPIC;
    const key = topic.toLowerCase();
    if (!groups.has(key)) groups.set(key, { topic, items: [] });
    groups.get(key)!.items.push(capture);
  }
  return [...groups.values()].sort((a, b) =>
    Number(a.topic === NO_TOPIC) - Number(b.topic === NO_TOPIC) || b.items.length - a.items.length || a.topic.localeCompare(b.topic));
}

/** Everyone with contact details, once each, by email when there is one. */
export function contacts(captures: Capture[]) {
  const people = new Map<string, Pick<Capture, "people" | "affiliation" | "email" | "link">>();
  for (const c of captures) {
    if (!c.people.trim() && !c.email.trim()) continue;
    const key = (c.email.trim() || c.people.trim()).toLowerCase();
    const known = people.get(key);
    people.set(key, {
      people: known?.people || c.people, affiliation: known?.affiliation || c.affiliation,
      email: known?.email || c.email, link: known?.link || c.link,
    });
  }
  return [...people.values()].sort((a, b) => a.people.localeCompare(b.people));
}
