import { useState } from "react";
import { today } from "../lib/dates";
import { safeUrl } from "../lib/schedule";
import { conferenceNotices } from "../lib/hebrewDays";
import type { Store, User } from "../lib/store";
import { checklistFor, type Preset } from "../lib/templates";
import type { Conference, Draft, StoredFile } from "../lib/types";
import type { Run } from "../useData";
import { Dialog } from "./Dialog";
import { Notices } from "./Notices";

/** Creates a conference with its checklist. A failure part way removes the half-made one. */
export async function createConference(store: Store, draft: Draft<Conference>, preset?: Preset) {
  const [conference] = await store.insert("conferences", [draft]);
  const conference_id = conference!.id;
  try {
    const tasks = checklistFor(draft.start_date, draft.end_date, today(), preset?.dueDates);
    await store.insert("tasks", tasks.map((t) => ({ ...t, conference_id })));
    if (preset) {
      await store.insert("events", preset.events.map((e) => ({ ...e, conference_id })));
      await store.insert("places", preset.places.map((p) => ({ ...p, conference_id })));
    }
  } catch (error) {
    await store.remove("conferences", conference_id).catch(() => {});
    throw error;
  }
  location.hash = `#/${conference_id}`;
}

type Props = { store: Store; user: User; run: Run; conference?: Conference; files?: StoredFile[]; onClose: () => void };

export function ConferenceForm({ store, user, run, conference, files = [], onClose }: Props) {
  const [start, setStart] = useState(conference?.start_date ?? "");

  const [end, setEnd] = useState(conference?.end_date ?? "");
  const notices = user.hideHebrewDays ? [] : conferenceNotices(start, end);

  function submit(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const draft: Draft<Conference> = {
      name: text("name"), start_date: text("start_date"), end_date: text("end_date"),
      city: text("city"), country: text("country"), venue: text("venue"),
      website: safeUrl(text("website")) ?? "", notes: text("notes"),
    };
    return run(() =>
      conference ? store.update("conferences", conference.id, draft) : createConference(store, draft));
  }

  return (
    <Dialog
      title={conference ? "עריכת כנס" : "כנס חדש"}
      onClose={onClose}
      onSubmit={submit}
      onDelete={conference && {
        confirm: `למחוק את ${conference.name} עם כל מה ששמור בו, כולל קבלות, תמונות והקלטות? אי אפשר לשחזר.`,
        run: async () => {
          const ok = await run(async () => {
            await store.removeBlobs(files.map((f) => f.path));
            await store.remove("conferences", conference.id);
          });
          if (ok) location.hash = "";
          return ok;
        },
      }}
    >
      <label>שם הכנס<input name="name" defaultValue={conference?.name} pattern=".*\S.*" required /></label>
      <div className="pair">
        <label>מתאריך<input name="start_date" type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
        <label>עד תאריך<input name="end_date" type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} required /></label>
      </div>
      <Notices items={notices} />
      <div className="pair">
        <label>עיר<input name="city" defaultValue={conference?.city} /></label>
        <label>מדינה<input name="country" defaultValue={conference?.country} /></label>
      </div>
      <label>מקום הכנס<input name="venue" defaultValue={conference?.venue} /></label>
      <label>אתר הכנס<input name="website" dir="ltr" inputMode="url" defaultValue={conference?.website} /></label>
      <label>הערות<textarea name="notes" rows={3} defaultValue={conference?.notes} /></label>
    </Dialog>
  );
}
