import { useCallback, useEffect, useRef, useState } from "react";
import { byTopic, emptyCapture } from "../lib/captures";
import { formatShort } from "../lib/dates";
import { keepNotes, sendNotes, unsentNotes, type Live } from "../lib/liveNotes";
import { openFile, removeFiles, saveFile, takeFiles } from "../lib/files";
import { canRecord, forgetRecording, record, recordingFile, savedRecordings, type Recording, type SavedRecording } from "../lib/recorder";
import type { Store, User } from "../lib/store";
import { CAPTURE_KINDS, type Capture, type CaptureKind, type Conference, type Draft, type StoredFile } from "../lib/types";
import type { Run } from "../useData";
import { useCropper } from "./Cropper";
import { Dialog } from "./Dialog";
import { isPhoto, Media } from "./Media";

type Props = { store: Store; user: User; run: Run; conference: Conference; captures: Capture[]; files: StoredFile[]; item?: string };

export function Captures(props: Props) {
  const { store, user, run, conference, captures, files, item } = props;
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [crop, cropScreen] = useCropper();
  const chosen = captures.find((c) => c.id === item);
  if (chosen) return <CaptureDetail key={chosen.id} {...props} capture={chosen} files={files.filter((f) => f.capture_id === chosen.id)} />;

  /** Photograph first and fill in the details later: a poster session leaves no time to type. */
  async function quickPhoto(input: HTMLInputElement) {
    const photos = await crop(takeFiles(input));
    if (!photos.length) return;
    setBusy(true);
    let created = "";
    await run(async () => {
      const [capture] = await store.insert("captures", [{ ...emptyCapture(conference), kind: "poster", title: `צילום מ־${clock()}` }]);
      created = capture!.id;
      for (const file of photos) await saveFile(store, user, file, { conference_id: conference.id, category: "capture", capture_id: created });
    });
    setBusy(false);
    if (created) location.hash = `#/${conference.id}/captures/${created}`;
  }

  /** A talk that was not planned: opens at once, and the name can wait. */
  async function startTalk() {
    setBusy(true);
    let created = "";
    await run(async () => {
      const [capture] = await store.insert("captures", [{ ...emptyCapture(conference), title: `הרצאה ב־${clock()}` }]);
      created = capture!.id;
    });
    setBusy(false);
    if (created) location.hash = `#/${conference.id}/captures/${created}`;
  }

  return (
    <>
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => void startTalk()}>הרצאה עכשיו</button>
        <label className="button file-pick">{busy ? "שומר…" : "צילום מהיר"}<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => void quickPhoto(e.target)} /></label>
        <button onClick={() => setAdding(true)}>הוספה עם פרטים</button>
        <a className="button" href={`#/${conference.id}/summary-report`}>יומן הכנס</a>
      </div>
      <p className="hint">הרצאה שכבר נמצאת בלו״ז אפשר לפתוח משם. אחרי צילום ייפתח מסך חיתוך, ואפשר לדלג עליו.</p>
      {cropScreen}
      {!captures.length && <p className="empty">כאן מתעדים עבודות של אחרים: צילומי פוסטרים ושקפים, הקלטות, הערות ופרטי קשר. הכול נאסף ליומן הכנס.</p>}
      {byTopic(captures).map(({ topic, items }) => (
        <section key={topic}>
          <h2>{topic}</h2>
          <ul className="rows">
            {items.map((c) => {
              const own = files.filter((f) => f.capture_id === c.id);
              const photos = own.filter(isPhoto).length;
              return (
                <li key={c.id}>
                  <a className="row" href={`#/${conference.id}/captures/${c.id}`}>
                    <span><strong>{c.important && "★ "}<bdi>{c.title}</bdi></strong>
                      <small>{CAPTURE_KINDS[c.kind]}{c.people && <>, <bdi>{c.people}</bdi></>}</small></span>
                    <span className="when">{formatShort(c.date)}<small>{[photos && (photos === 1 ? "תמונה אחת" : `${photos} תמונות`), own.length > photos && "הקלטה"].filter(Boolean).join(", ")}</small></span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {adding && <CaptureForm store={store} run={run} conference={conference} captures={captures} onClose={() => setAdding(false)} />}
    </>
  );
}

const clock = () => new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });

/** Typed straight on the page during a talk, with nothing to press. */
function LiveNotes({ store, user, run, capture }: { store: Store; user: User; run: Run; capture: Capture }) {
  const [live, setLive] = useState<Live>({ title: capture.title, people: capture.people, notes: capture.notes, ideas: capture.ideas ?? "" });
  const [status, setStatus] = useState("");
  const touched = useRef(false);
  const send = useCallback(async () => {
    try {
      await sendNotes(store, user.id, capture.id);
      setStatus(Object.keys(unsentNotes(user.id, capture.id)).length ? "" : "נשמר");
    } catch (error) {
      setStatus(navigator.onLine && error instanceof Error ? `שמור בטלפון בלבד. ${error.message}` : "אין רשת. שמור בטלפון, ויישלח כשתחזור הרשת.");
    }
  }, [store, user.id, capture.id]);
  useEffect(() => {
    if (!touched.current) return;
    const timer = setTimeout(() => void send(), 1000);
    return () => clearTimeout(timer);
  }, [live, send]);
  useEffect(() => {
    const online = () => { if (touched.current) void send(); };
    addEventListener("online", online);
    return () => {
      removeEventListener("online", online);
      // The other screens read the loaded data, so refresh it on the way out.
      if (touched.current) void send().then(() => run(async () => {}));
    };
  }, [send, run]);
  const set = (patch: Live) => {
    touched.current = true;
    keepNotes(user.id, capture.id, patch);
    setLive({ ...live, ...patch });
    setStatus("");
  };
  return (
    <div className="live-notes">
      <label className="long-text"><strong>כותרת</strong><input dir="auto" value={live.title} onChange={(e) => set({ title: e.target.value })}
        onFocus={(e) => { if (/^(הרצאה ב־|צילום מ־)\d/.test(e.target.value)) e.target.select(); }} /></label>
      <label className="long-text"><strong>{capture.kind === "talk" ? "מרצה" : "חוקרים"}</strong><input dir="auto" value={live.people} onChange={(e) => set({ people: e.target.value })} /></label>
      <label className="long-text"><strong>ראשי פרקים</strong><textarea dir="auto" rows={5} value={live.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <label className="long-text"><strong>רעיונות שלי</strong><textarea dir="auto" rows={2} value={live.ideas} onChange={(e) => set({ ideas: e.target.value })} /></label>
      <p className="hint" role="status">{status || "נשמר לבד תוך כדי כתיבה."}</p>
    </div>
  );
}

function CaptureDetail({ store, user, run, conference, captures, capture: c, files }: Props & { capture: Capture }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [crop, cropScreen] = useCropper();

  async function addPhotos(input: HTMLInputElement) {
    const photos = await crop(takeFiles(input));
    if (!photos.length) return;
    setBusy(true);
    await run(async () => {
      for (const file of photos) await saveFile(store, user, file, { conference_id: conference.id, category: "capture", capture_id: c.id });
    });
    setBusy(false);
  }
  const remove = (file: StoredFile) => { if (confirm("למחוק? אי אפשר לשחזר.")) void run(() => removeFiles(store, [file])); };

  return (
    <section>
      <a href={`#/${conference.id}/captures`}>כל התיעוד</a>
      <div className="top">
        <p className="hint">{c.important && "★ "}{[CAPTURE_KINDS[c.kind], formatShort(c.date), c.topic, c.affiliation, c.email].filter(Boolean).map((part, i) => <span key={i}>{i > 0 && ", "}<bdi>{part}</bdi></span>)}</p>
        <button className="quiet" onClick={() => setEditing(true)}>עריכת פרטים</button>
      </div>
      <LiveNotes store={store} user={user} run={run} capture={c} />
      <div className="actions">
        <label className="button file-pick">{busy ? "שומר…" : "צילום"}<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => void addPhotos(e.target)} /></label>
        <label className="button file-pick">מהגלריה<input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => void addPhotos(e.target)} /></label>
      </div>
      <p className="hint">אחרי הצילום או הבחירה ייפתח מסך חיתוך, ואפשר לדלג עליו.</p>
      {cropScreen}
      <Recorder store={store} user={user} run={run} conference={conference} captureId={c.id} />
      <div className="photos">
        {files.map((f) => (
          <figure key={f.id} className={isPhoto(f) ? "" : "sound"}>
            {isPhoto(f) ? <button className="bare" aria-label="הגדלת התמונה" onClick={() => openFile(store, run, f)}><Media store={store} file={f} alt={c.title} /></button> : <Media store={store} file={f} alt={f.name} />}
            <button className="quiet" onClick={() => remove(f)}>מחיקה</button>
          </figure>
        ))}
      </div>
      {editing && <CaptureForm store={store} run={run} conference={conference} captures={captures} capture={c} files={files} onClose={() => setEditing(false)} />}
    </section>
  );
}

function Recorder({ store, user, run, conference, captureId }: { store: Store; user: User; run: Run; conference: Conference; captureId: string }) {
  const [active, setActive] = useState<Recording | null>(null);
  const [now, setNow] = useState(0);
  const [saved, setSaved] = useState<SavedRecording[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef<Recording | null>(null);

  const refresh = useCallback(() => savedRecordings(captureId).then(setSaved, () => {}), [captureId]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => { clearInterval(timer); removeEventListener("beforeunload", warn); };
  }, [active]);
  // Leaving this screen ends the recording; its parts stay on the phone and are offered next time.
  useEffect(() => () => void current.current?.stop(), []);

  async function upload(recording: SavedRecording) {
    setBusy(true);
    setMessage("מעלה את ההקלטה…");
    const ok = await run(() => saveFile(store, user, recordingFile(recording), { conference_id: conference.id, category: "capture", capture_id: captureId }));
    if (ok) await forgetRecording(captureId, recording.started);
    setMessage(ok ? "" : "ההעלאה נכשלה. ההקלטה שמורה בטלפון, ואפשר לנסות שוב.");
    setBusy(false);
    await refresh();
  }
  async function start() {
    setMessage("");
    try {
      const recording = await record(captureId, (error) => {
        current.current = null;
        setActive(null);
        if (error) setMessage("ההקלטה נעצרה כי אין מקום פנוי בטלפון.");
        void savedRecordings(captureId).then((all) => {
          setSaved(all);
          const done = all.find((r) => r.started === recording.started);
          if (done) void upload(done);
        });
      });
      current.current = recording;
      setNow(Date.now());
      setActive(recording);
    } catch {
      setMessage("אין גישה למיקרופון. צריך לאשר אותה בהגדרות האתר בדפדפן.");
    }
  }

  if (!canRecord()) return null;
  const seconds = active ? Math.max(0, Math.floor((now - active.started) / 1000)) : 0;
  return (
    <div className="recorder">
      {active ? (
        <button className="danger-fill" onClick={() => void active.stop()}>עצירה ושמירה <bdi>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</bdi></button>
      ) : (
        <button disabled={busy} onClick={() => void start()}>הקלטה</button>
      )}
      <p className="hint">{active ? "להשאיר את המסך הזה פתוח עד סוף ההרצאה." : "כשעה תופסת 14MB. להקליט רק ברשות המרצה."}</p>
      {message && <p role="status">{message}</p>}
      {!active && !busy && saved.map((r) => (
        <div key={r.started} className="actions">
          <button className="primary" onClick={() => void upload(r)}>העלאת הקלטה שנשארה בטלפון</button>
          <button className="danger" onClick={() => { if (confirm("למחוק את ההקלטה? אי אפשר לשחזר.")) void forgetRecording(captureId, r.started).then(refresh); }}>מחיקה</button>
        </div>
      ))}
    </div>
  );
}

type FormProps = { store: Store; run: Run; conference: Conference; captures: Capture[]; capture?: Capture; files?: StoredFile[]; onClose: () => void };

function CaptureForm({ store, run, conference, captures, capture, files = [], onClose }: FormProps) {
  const initial = capture ?? emptyCapture(conference);
  const topics = [...new Set(captures.map((c) => c.topic).filter(Boolean))];

  async function submit(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const details = {
      kind: text("kind") as CaptureKind, date: text("date"), topic: text("topic"), affiliation: text("affiliation"),
      email: text("email"), link: text("link"), important: form.get("important") === "on",
    };
    return run(async () => {
      if (capture) return store.update("captures", capture.id, details);
      const draft: Draft<Capture> = { ...initial, ...details, title: text("title"), people: text("people"), notes: text("notes") };
      const [created] = await store.insert("captures", [draft]);
      location.hash = `#/${conference.id}/captures/${created!.id}`;
    });
  }

  return (
    <Dialog title={capture ? "עריכת פרטים" : "הרצאה או פוסטר"} onClose={onClose} onSubmit={submit}
      onDelete={capture && {
        confirm: `למחוק את ${capture.title} עם כל התמונות וההקלטות?`,
        run: async () => {
          const ok = await run(async () => {
            await removeFiles(store, files);
            await store.remove("captures", capture.id);
          });
          if (ok) location.hash = `#/${conference.id}/captures`;
          return ok;
        },
      }}>
      <div className="pair">
        <label>סוג
          <select name="kind" defaultValue={initial.kind}>
            {Object.entries(CAPTURE_KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>תאריך<input name="date" type="date" defaultValue={initial.date} required /></label>
      </div>
      {/* On an existing one these are typed on the page itself. */}
      {!capture && <label>כותרת<input name="title" dir="auto" pattern=".*\S.*" required /></label>}
      <label>נושא, לסידור היומן<input name="topic" dir="auto" list="topics" defaultValue={initial.topic} /></label>
      <datalist id="topics">{topics.map((t) => <option key={t} value={t} />)}</datalist>
      {!capture && <label>חוקרים<input name="people" dir="auto" /></label>}
      <label>שיוך<input name="affiliation" dir="auto" defaultValue={initial.affiliation} /></label>
      <label>מייל<input name="email" type="email" dir="ltr" defaultValue={initial.email} /></label>
      <label>קישור או DOI<input name="link" dir="ltr" inputMode="url" defaultValue={initial.link} /></label>
      {!capture && <label>ראשי פרקים<textarea name="notes" dir="auto" rows={4} /></label>}
      <label className="check"><input type="checkbox" name="important" defaultChecked={initial.important} />חשוב</label>
    </Dialog>
  );
}
