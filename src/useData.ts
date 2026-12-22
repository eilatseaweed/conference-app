import { useCallback, useEffect, useState } from "react";
import { sendAllNotes, unsentNotes } from "./lib/liveNotes";
import type { Store } from "./lib/store";
import type { Tables } from "./lib/types";

export type Data = { [T in keyof Tables]: Tables[T][] };

export function useData(store: Store, userId: string, onError: (error: unknown) => void) {
  const [data, setData] = useState<Data | null>(null);

  const reload = useCallback(async () => {
    const [conferences, events, tasks, files, expenses, captures, places, institutions, forms, cards] = await Promise.all([
      store.list("conferences"),
      store.list("events"),
      store.list("tasks"),
      store.list("files"),
      store.list("expenses"),
      store.list("captures"),
      store.list("places"),
      store.list("institutions"),
      store.list("forms"),
      store.list("cards"),
    ]);
    conferences.sort((a, b) => a.start_date.localeCompare(b.start_date));
    tasks.sort((a, b) => a.position - b.position);
    expenses.sort((a, b) => a.date.localeCompare(b.date));
    const loaded: Data = { conferences, events, tasks, files, expenses, captures: captures.map((c) => ({ ...c, ...unsentNotes(userId, c.id) })), places, institutions, forms, cards };
    setData(loaded);
    return loaded;
  }, [store, userId]);

  useEffect(() => {
    // Notes typed without a network are sent on opening the app and whenever the network returns.
    const load = async () => { if (await sendAllNotes(store, userId, (await reload()).captures)) await reload(); };
    const start = () => void load().catch(onError);
    start();
    addEventListener("online", start);
    return () => removeEventListener("online", start);
  }, [reload, onError, store, userId]);

  /** Runs a change, then refreshes. Resolves to false when it failed, so forms can stay open. */
  const run = useCallback(
    async (change: () => Promise<unknown>) => {
      try {
        await change();
        await reload();
        return true;
      } catch (error) {
        onError(error);
        return false;
      }
    },
    [reload, onError],
  );
  return { data, run, reload };
}
export type Run = ReturnType<typeof useData>["run"];
