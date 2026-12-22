import type { Store } from "./store";
import type { Capture } from "./types";

/**
 * What is typed during a talk. It is kept on the phone at once and sent to the database when there is a network,
 * because conference halls often have none. Only fields that changed are kept, and only until they are sent.
 */
export type Live = Partial<Pick<Capture, "title" | "people" | "notes" | "ideas">>;
const keyOf = (userId: string, id: string) => `conf:notes:${userId}:${id}`;
/** Used when the phone's storage is full, so that typing still reaches the database. */
const memory = new Map<string, string>();
const read = (key: string) => memory.get(key) ?? localStorage.getItem(key);

export function unsentNotes(userId: string, id: string): Live {
  return JSON.parse(read(keyOf(userId, id)) ?? "{}") as Live;
}
export function keepNotes(userId: string, id: string, patch: Live) {
  const key = keyOf(userId, id);
  const text = JSON.stringify({ ...unsentNotes(userId, id), ...patch });
  try {
    localStorage.setItem(key, text);
    memory.delete(key);
  } catch {
    memory.set(key, text);
  }
}
function forget(key: string) {
  memory.delete(key);
  localStorage.removeItem(key);
}

let queue: Promise<unknown> = Promise.resolve();
/** Sends what is waiting for one talk, after any earlier send. What is typed meanwhile stays for the next time. */
export function sendNotes(store: Store, userId: string, id: string): Promise<void> {
  const key = keyOf(userId, id);
  const sent = queue.then(async () => {
    const text = read(key);
    if (!text) return;
    const live = JSON.parse(text) as Live;
    // A talk must have a title; while the field is empty the old one stays.
    if (!live.title?.trim()) delete live.title;
    if (Object.keys(live).length) await store.update("captures", id, live);
    if (read(key) === text) forget(key);
  });
  queue = sent.catch(() => {});
  return sent;
}

/** Sends everything left on the phone. Resolves to whether anything was sent. */
export async function sendAllNotes(store: Store, userId: string, captures: Capture[]): Promise<boolean> {
  const prefix = keyOf(userId, "");
  let any = false;
  for (const key of new Set([...Object.keys(localStorage), ...memory.keys()])) {
    if (!key.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    if (!captures.some((c) => c.id === id)) continue;
    any = await sendNotes(store, userId, id).then(() => true, () => any);
  }
  return any;
}
