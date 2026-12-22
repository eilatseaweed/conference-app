import { useCallback, useEffect, useRef, useState } from "react";
import type { Store } from "../lib/store";
import type { Forms, FormKind, SavedForm } from "../lib/types";
import type { Run } from "../useData";

type Signed = { signature: string; signedOn: string };
type Open = { data: Forms[FormKind]; rowId?: string; dirty: boolean; saving: number; queue: Promise<boolean> };
/**
 * Forms with changes on their way to the database. Two screens edit the same form, so the next
 * screen continues from here and not from the loaded copy, which may be a moment behind.
 */
const unsaved = new Map<string, Open>();

/**
 * A long form that saves itself a moment after typing stops, one save at a time,
 * and once more when leaving the screen.
 */
export function useSavedForm<K extends FormKind>(
  { store, run, conferenceId, kind, existing, draft }:
  { store: Store; run: Run; conferenceId: string; kind: K; existing?: SavedForm; draft: () => Forms[K] },
) {
  const key = `${conferenceId}:${kind}`;
  const [open] = useState<Open>(() => unsaved.get(key)
    ?? { data: existing?.data ?? draft(), rowId: existing?.id, dirty: !existing, saving: 0, queue: Promise.resolve(true) });
  const [form, setForm] = useState(open.data as Forms[K]);
  const [status, setStatus] = useState("");

  const save = useCallback(() => {
    open.saving++;
    unsaved.set(key, open);
    open.queue = open.queue.then(async () => {
      let ok = true;
      if (open.dirty) {
        open.dirty = false;
        setStatus("שומר…");
        ok = await run(async () => {
          if (open.rowId) return store.update("forms", open.rowId, { data: open.data });
          const [row] = await store.insert("forms", [{ conference_id: conferenceId, kind, data: open.data }]);
          open.rowId = row!.id;
        });
        if (!ok) open.dirty = true;
        setStatus(ok ? "נשמר" : "לא נשמר");
      }
      open.saving--;
      if (!open.dirty && !open.saving) unsaved.delete(key);
      return ok;
    });
    return open.queue;
  }, [open, key, run, store, conferenceId, kind]);

  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) return;
    const timer = setTimeout(() => void save(), 1000);
    return () => clearTimeout(timer);
  }, [form, save]);
  useEffect(() => () => { if (touched.current) void save(); }, [save]);

  /** A signature belongs to the exact content that was signed, so a change removes it unless it is about something else. */
  const change = useCallback((patch: Partial<Forms[K]>, keepSignature = false) => {
    const unsigned: Signed = { signature: "", signedOn: "" };
    open.data = { ...open.data, ...(keepSignature ? {} : unsigned), ...patch } as Forms[K];
    open.dirty = touched.current = true;
    unsaved.set(key, open);
    setForm(open.data as Forms[K]);
  }, [open, key]);
  /** The newest content, also inside a callback that started before the last change. */
  const latest = useCallback(() => open.data as Forms[K], [open]);
  return { form, latest, change, save, status };
}
