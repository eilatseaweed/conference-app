import { useState } from "react";
import { emptyCapture } from "../lib/captures";
import { formatDate, formatShort, formatTime, formatWeekday, relativeDay, today } from "../lib/dates";
import { hebrewDay, travelNotice, tripNotices } from "../lib/hebrewDays";
import { eventsOn, tripDays } from "../lib/schedule";
import type { Store, User } from "../lib/store";
import { EVENT_KINDS, type Capture, type ConfEvent, type Conference, type Draft, type EventKind } from "../lib/types";
import type { Run } from "../useData";
import { Dialog } from "./Dialog";
import { Notices } from "./Notices";

type Props = { store: Store; user: User; run: Run; conference: Conference; events: ConfEvent[]; captures: Capture[] };

export function Schedule({ store, user, run, conference, events, captures }: Props) {
  const days = tripDays(conference, events);
  const now = today();
  const [chosen, setChosen] = useState(days.includes(now) ? now : conference.start_date);
  const day = days.includes(chosen) ? chosen : conference.start_date;
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [editing, setEditing] = useState<ConfEvent | "new" | null>(null);

  const special = (d: string) => (user.hideHebrewDays ? null : hebrewDay(d));
  const notices = user.hideHebrewDays ? [] : tripNotices(conference, events);
  const deadlines = events.filter((e) => e.kind === "deadline").sort((a, b) => a.date.localeCompare(b.date));
  const all = eventsOn(day, events.filter((e) => e.kind !== "deadline"));
  const shown = onlyStarred ? all.filter((e) => e.important) : all;
  const count = (kind: EventKind) => all.filter((e) => e.kind === kind).length;
  const starred = all.filter((e) => e.important).length;
  const overview = [
    count("my_talk") && "ההצגה שלך היום",
    count("travel") && (count("travel") === 1 ? "נסיעה אחת" : `${count("travel")} נסיעות`),
    count("session") && (count("session") === 1 ? "סשן אחד" : `${count("session")} סשנים`),
    starred > 0 && (starred === 1 ? "אחד מסומן כחשוב" : `${starred} מסומנים כחשובים`),
  ].filter(Boolean).join(", ");
  const [opening, setOpening] = useState(false);
  /** Opens the notes on a planned talk, already titled and dated, so that only the content is left to type. */
  async function openNotes(e: ConfEvent) {
    let id = captures.find((c) => c.event_id === e.id)?.id;
    if (!id) {
      setOpening(true);
      await run(async () => {
        const kind = e.kind === "social" ? "conversation" : "talk";
        const [created] = await store.insert("captures", [{ ...emptyCapture(conference), kind, title: e.title, date: day, event_id: e.id }]);
        id = created!.id;
      });
      setOpening(false);
    }
    if (id) location.hash = `#/${conference.id}/captures/${id}`;
  }
  const star = (e: ConfEvent) => void run(() => store.update("events", e.id, { important: !e.important }));

  return (
    <>
      {notices.length > 0 && <section><h2>שבתות וחגים</h2><Notices items={notices} /></section>}
      {deadlines.length > 0 && (
        <section>
          <h2>מועדים</h2>
          <ul className="rows">
            {deadlines.map((e) => (
              <li key={e.id}>
                <button className={e.date < now ? "row passed" : "row"} onClick={() => setEditing(e)}>
                  <span><strong>{e.title}</strong>{e.notes && <small>{e.notes}</small>}</span>
                  <span className="when">{formatShort(e.date)}<small>{relativeDay(e.date)}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>יום אחר יום</h2>
        <div className="days">
          {days.map((d) => (
            <button key={d} aria-pressed={d === day} onClick={() => setChosen(d)}
              className={[special(d)?.kind, d >= conference.start_date && d <= conference.end_date && "conf-day"].filter(Boolean).join(" ")}>
              <small>{formatWeekday(d).replace("יום ", "")}</small>{formatShort(d)}
              {special(d) && special(d)!.name !== "שבת" && <small className="holy-name">{special(d)!.name}</small>}
            </button>
          ))}
        </div>
        <div className="day-head">
          <div><h3>{formatWeekday(day)}, {formatDate(day)}</h3>{special(day) && <span className={`badge ${special(day)!.kind}`}>{special(day)!.name}</span>}<p>{overview || "עוד אין אירועים ביום הזה"}</p></div>
          {(starred > 0 || onlyStarred) && (
            <button aria-pressed={onlyStarred} onClick={() => setOnlyStarred(!onlyStarred)}>★ רק חשובים</button>
          )}
        </div>
        <ul className="timeline">
          {shown.map((e) => (
            <li key={e.id} className={e.kind}>
              <span className="time"><bdi>{e.date === day ? (e.start_time ? formatTime(e.start_time) : "כל היום") : "המשך"}</bdi></span>
              <button className="event" onClick={() => setEditing(e)}>
                <strong><bdi>{e.title}</bdi></strong>
                <small>{[EVENT_KINDS[e.kind], e.location].filter(Boolean).join(", ")}</small>
                {e.end_time && <small>עד {e.end_date && e.end_date !== e.date ? `${formatShort(e.end_date)}, ` : ""}{formatTime(e.end_time)}</small>}
                {e.notes && <small>{e.notes}</small>}
              </button>
              <button className="star" aria-pressed={e.important} aria-label={`סימון ${e.title} כחשוב`} onClick={() => star(e)}>{e.important ? "★" : "☆"}</button>
              {e.kind !== "travel" && <button className="quiet to-notes" disabled={opening} aria-label={`תיעוד ${e.title}`} onClick={() => void openNotes(e)}>{captures.some((c) => c.event_id === e.id) ? "לתיעוד שלי" : "תיעוד"}</button>}
            </li>
          ))}
        </ul>
        <button className="primary" onClick={() => setEditing("new")}>הוספה ללו״ז</button>
      </section>
      {editing && (
        <EventForm store={store} user={user} run={run} conference={conference} day={day} onSaved={setChosen}
          event={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

type FormProps = { store: Store; user: User; run: Run; conference: Conference; day: string; event?: ConfEvent; onSaved: (day: string) => void; onClose: () => void };

function EventForm({ store, user, run, conference, day, event, onSaved, onClose }: FormProps) {
  const [kind, setKind] = useState<EventKind>(event?.kind ?? "session");
  const [date, setDate] = useState(event?.date ?? day);

  const [until, setUntil] = useState({ end_date: event?.end_date ?? "", end_time: event?.end_time?.slice(0, 5) ?? "" });
  const notice = kind === "travel" && !user.hideHebrewDays ? travelNotice({ date, start_time: null, ...until }) : null;

  async function submit(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const draft: Draft<ConfEvent> = {
      conference_id: conference.id, kind, date, title: text("title"),
      start_time: text("start_time") || null, end_time: text("end_time") || null,
      end_date: text("end_date") || null, location: text("location"), notes: text("notes"),
      important: form.get("important") === "on",
    };
    const ok = await run(() => event ? store.update("events", event.id, draft) : store.insert("events", [draft]));
    if (ok && kind !== "deadline") onSaved(date);
    return ok;
  }

  return (
    <Dialog title={event ? "עריכה" : "הוספה ללו״ז"} onClose={onClose} onSubmit={submit}
      onDelete={event && { confirm: `למחוק את ${event.title}?`, run: () => run(() => store.remove("events", event.id)) }}>
      <label>סוג
        <select value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
          {Object.entries(EVENT_KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>{kind === "travel" ? "נסיעה (למשל מספר טיסה ומסלול)" : "כותרת"}
        <input name="title" defaultValue={event?.title} pattern=".*\S.*" required /></label>
      <div className="pair">
        <label>{kind === "travel" ? "תאריך יציאה" : "תאריך"}<input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>{kind === "travel" ? "שעת יציאה" : "שעה"}<input name="start_time" type="time" defaultValue={event?.start_time?.slice(0, 5) ?? ""} /></label>
      </div>
      {kind !== "deadline" && (
        <div className="pair">
          <label>{kind === "travel" ? "תאריך הגעה" : "עד תאריך"}<input name="end_date" type="date" min={date} value={until.end_date} onChange={(e) => setUntil({ ...until, end_date: e.target.value })} /></label>
          <label>{kind === "travel" ? "שעת הגעה" : "עד שעה"}<input name="end_time" type="time" value={until.end_time} onChange={(e) => setUntil({ ...until, end_time: e.target.value })} /></label>
        </div>
      )}
      <Notices items={notice ? [notice] : []} />
      {kind === "travel" && <p className="hint">כל שעה לפי השעון המקומי באותו מקום.</p>}
      {kind !== "deadline" && <label>מקום<input name="location" defaultValue={event?.location} /></label>}
      <label>הערות<textarea name="notes" rows={2} defaultValue={event?.notes} /></label>
      <label className="check"><input type="checkbox" name="important" defaultChecked={event?.important} />חשוב</label>
    </Dialog>
  );
}
