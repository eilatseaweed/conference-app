import { useCallback, useEffect, useRef, useState } from "react";
import type { Store } from "../lib/store";
import type { Forms, FormKind, SavedForm } from "../lib/types";
import type { Run } from "../useData";

type Signed = { signature: string; signedOn: string };

/**
 * A long form that saves itself a moment after typing stops, one save at a time,
 * and once more when leaving the screen.
 */
export function useSavedForm<K extends FormKind>(
  { store, run, conferenceId, kind, existing, draft }:
  { store: Store; run: Run; conferenceId: string; kind: K; existing?: SavedForm; draft: () => Forms[K] },
) {
  const [form, setForm] = useState<Forms[K]>(() => (existing?.data as Forms[K] | undefined) ?? draft());
  const [status, setStatus] = useState("");
  const rowId = useRef(existing?.id);
  const latest = useRef(form);
  const dirty = useRef(!existing);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  const save = useCallback(() => {
    queue.current = queue.current.then(async () => {
      if (!dirty.current) return true;
      dirty.current = false;
      setStatus("שומר…");
      const ok = await run(async () => {
        if (rowId.current) return store.update("forms", rowId.current, { data: latest.current });
        const [row] = await store.insert("forms", [{ conference_id: conferenceId, kind, data: latest.current }]);
        rowId.current = row!.id;
      });
      if (!ok) dirty.current = true;
      setStatus(ok ? "נשמר" : "לא נשמר");
      return ok;
    });
    return queue.current;
  }, [run, store, conferenceId, kind]);

  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) return;
    const timer = setTimeout(() => void save(), 1000);
    return () => clearTimeout(timer);
  }, [form, save]);
  useEffect(() => () => { if (touched.current) void save(); }, [save]);

  const change = useCallback((patch: Partial<Forms[K]>) => {
    // A signature belongs to the exact content that was signed.
    const unsigned: Signed = { signature: "", signedOn: "" };
    latest.current = { ...latest.current, ...unsigned, ...patch };
    dirty.current = touched.current = true;
    setForm(latest.current);
  }, []);
  return { form, latest, change, save, status };
}
