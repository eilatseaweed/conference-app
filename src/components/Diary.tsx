import { useState } from "react";
import { byTopic, contacts } from "../lib/captures";
import { formatDate, formatWeekday } from "../lib/dates";
import { diaryDays, emptyDiary, gather, type Diary } from "../lib/diary";
import { safeUrl } from "../lib/schedule";
import type { Store } from "../lib/store";
import { CAPTURE_KINDS, type Capture, type Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { isPhoto, Media } from "./Media";
import { Report, savedName } from "./Reports";
import { useSavedForm } from "./useSavedForm";

type Props = { store: Store; run: Run; conference: Conference; data: Data };

/** Everything documented at the conference, day by day, with the person's own summaries between. */
export function ConferenceDiary({ store, run, conference, data }: Props) {
  const { captures, files, events } = data;
  const { form, change, save, status } = useSavedForm({
    store, run, conferenceId: conference.id, kind: "diary",
    existing: data.forms.find((f) => f.kind === "diary"), draft: emptyDiary,
  });
  const [name, setName] = useState(savedName);
  const [topics, setTopics] = useState(false);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const photos = files.filter((f) => f.capture_id && isPhoto(f) && captures.some((c) => c.id === f.capture_id));
  const people = contacts(captures);
  const days = diaryDays(conference, captures, events, form);
  const gathered = gather(form, captures);
  const canGather = gathered.studies !== form.studies || gathered.next !== form.next;
  const edit = (patch: Partial<Diary>) => change(patch, true);
  const daySummary = (day: string) => (
    <Text title="סיכום היום" value={form.days[day] ?? ""} onChange={(text) => edit({ days: { ...form.days, [day]: text } })} />
  );

  const entry = (c: Capture) => {
    const link = safeUrl(c.link);
    const own = files.filter((f) => f.capture_id === c.id);
    return (
      <article key={c.id}>
        <div className="top">
          <h3>{c.important && "★ "}<bdi>{c.title}</bdi></h3>
          <a className="no-print" href={`#/${conference.id}/captures/${c.id}`} aria-label={`עריכת ${c.title}`}>עריכה</a>
        </div>
        <p className="hint">{[CAPTURE_KINDS[c.kind], topics && formatDate(c.date), c.people, c.affiliation].filter(Boolean).map((part, i) => <span key={i}>{i > 0 && ", "}<bdi>{part}</bdi></span>)}</p>
        {c.notes && <p className="pre" dir="auto">{c.notes}</p>}
        {c.ideas && <div><strong>רעיונות שלי</strong><p className="pre" dir="auto">{c.ideas}</p></div>}
        {link && <p><a href={link} target="_blank" rel="noreferrer"><bdi>{c.link}</bdi></a></p>}
        <div className="photos">{own.filter(isPhoto).map((f) => (
          <Media key={f.id} store={store} file={f} alt={c.title} onSettled={() => setLoaded((before) => (before.has(f.id) ? before : new Set(before).add(f.id)))} />
        ))}</div>
        {own.some((f) => !isPhoto(f)) && <p className="hint">יש הקלטה שמורה באפליקציה.</p>}
      </article>
    );
  };

  return (
    <Report title="יומן הכנס" conference={conference} back="captures" name={name} onName={setName} waiting={photos.filter((f) => !loaded.has(f.id)).length}
      actions={captures.length > 0 && <button aria-pressed={topics} onClick={() => setTopics(!topics)}>סידור לפי נושא</button>}>
      {status && (
        <p className="no-print" role="status">{status}{status === "לא נשמר" && <> <button onClick={() => void save()}>ניסיון נוסף</button></>}</p>
      )}
      {!days.length && <p className="empty">היומן יתמלא מההרצאות, מהפוסטרים ומהתמונות שמתעדים, יום אחר יום.</p>}
      {topics ? (
        <>
          {byTopic(captures).map(({ topic, items }) => <section key={topic}><h2>{topic}</h2>{items.map(entry)}</section>)}
          {days.some(({ day }) => form.days[day]?.trim()) && (
            <section>
              <h2>סיכומי הימים</h2>
              {days.filter(({ day }) => form.days[day]?.trim()).map(({ day }) => <article key={day}><h3>{formatWeekday(day)}, {formatDate(day)}</h3><p className="pre" dir="auto">{form.days[day]}</p></article>)}
            </section>
          )}
        </>
      ) : days.map(({ day, items }) => (
        <section key={day} className={items.length || form.days[day]?.trim() ? "" : "no-print"}>
          <h2>{formatWeekday(day)}, {formatDate(day)}</h2>
          {items.map(entry)}
          {daySummary(day)}
        </section>
      ))}
      <section className={form.information.trim() || form.studies.trim() || form.next.trim() ? "" : "no-print"}>
        <h2>מה יצא לי מהכנס</h2>
        {canGather && (
          <div className="actions no-print"><button onClick={() => edit(gathered)}>איסוף מהתיעוד</button>
            <p className="hint">מוסיף את העבודות שסומנו כחשובות ואת הרעיונות שלי. מה שכבר כתוב נשאר.</p></div>
        )}
        <Text title="מידע חדש" value={form.information} onChange={(information) => edit({ information })} />
        <Text title="מחקרים מעניינים" value={form.studies} onChange={(studies) => edit({ studies })} />
        <Text title="רעיונות והמשך" value={form.next} onChange={(next) => edit({ next })} />
      </section>
      {people.length > 0 && (
        <section>
          <h2>אנשי קשר</h2>
          <div className="table-wrap"><table>
            <thead><tr><th>שם</th><th>שיוך</th><th>מייל</th></tr></thead>
            <tbody>{people.map((p) => <tr key={p.email + p.people}><td><bdi>{p.people}</bdi></td><td><bdi>{p.affiliation}</bdi></td><td>{p.email && <a href={`mailto:${encodeURIComponent(p.email).replace("%40", "@")}`}><bdi>{p.email}</bdi></a>}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
    </Report>
  );
}

/** Typed on screen; printed as plain text, or not at all when empty. */
function Text({ title, value, onChange }: { title: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className={value.trim() ? "" : "no-print"}>
      <label className="long-text"><strong>{title}</strong>
        <textarea className="no-print" dir="auto" rows={3} value={value} onChange={(e) => onChange(e.target.value)} /></label>
      <p className="pre print-only" dir="auto">{value}</p>
    </div>
  );
}
