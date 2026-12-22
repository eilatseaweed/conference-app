import { useState } from "react";
import { addMonths, daysBetween, formatMonth, formatRange, formatShort, monthGrid, relativeDay, today } from "../lib/dates";
import { hebrewDay } from "../lib/hebrewDays";
import { eventsOn } from "../lib/schedule";
import type { Store, User } from "../lib/store";
import { ISAP_2027 } from "../lib/templates";
import type { Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { BackupSection } from "./BackupSection";
import { ConferenceForm, createConference } from "./ConferenceForm";

type Props = { store: Store; user: User; onUser: (user: User) => void; data: Data; run: Run; reload: () => Promise<Data> };

export function Home({ store, user, onUser, data, run, reload }: Props) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = today();
  const upcoming = data.conferences.filter((c) => c.end_date >= now);
  const past = data.conferences.filter((c) => c.end_date < now).reverse();
  const nameOf = (id: string) => data.conferences.find((c) => c.id === id)?.name ?? "";
  const hasIsap = data.conferences.some((c) => c.name === ISAP_2027.conference.name);

  const next = [
    ...data.events.filter((e) => e.kind === "deadline" && e.date >= now)
      .map((e) => ({ id: e.id, conference: e.conference_id, title: e.title, date: e.date, tab: "schedule" })),
    ...data.tasks.filter((t) => !t.done && t.due_date)
      .map((t) => ({ id: t.id, conference: t.conference_id, title: t.title, date: t.due_date!, tab: "tasks" })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    // A deadline and its checklist item share a title and a day; show them once.
    .filter((item, i, all) => all.findIndex((o) => o.title === item.title && o.date === item.date && o.conference === item.conference) === i)
    .slice(0, 5);

  async function addIsap() {
    setBusy(true);
    await run(() => createConference(store, ISAP_2027.conference, ISAP_2027));
    setBusy(false);
  }

  async function toggleHebrewDays() {
    const hideHebrewDays = !user.hideHebrewDays;
    if (await run(() => store.setHideHebrewDays(hideHebrewDays))) onUser({ ...user, hideHebrewDays });
  }

  return (
    <main className="page">
      <header className="top">
        <h1>כנסים</h1>
        {!store.demo && <button className="quiet" title={user.email} onClick={() => void store.signOut()}>יציאה</button>}
      </header>
      {store.demo && <p className="notice">מצב הדגמה: הנתונים נשמרים רק בדפדפן הזה.</p>}

      {upcoming.map((c) => <ConferenceCard key={c.id} conference={c} data={data} />)}
      {!upcoming.length && <p className="empty">אין כנסים קרובים. אפשר להוסיף כנס, והצ׳ק־ליסט ייווצר לבד לפי התאריך.</p>}
      <div className="actions">
        <button className="primary" onClick={() => setAdding(true)}>הוספת כנס</button>
        {!hasIsap && now <= ISAP_2027.conference.end_date && (
          <button disabled={busy} onClick={() => void addIsap()}>הוספת ISAP 2027</button>
        )}
        <a className="button" href="#/card">הכרטיס שלי</a>
        {data.forms.length > 0 && <a className="button" href="#/reports">הדו״חות שלי</a>}
      </div>

      {next.length > 0 && (
        <section>
          <h2>הדברים הבאים</h2>
          <ul className="rows">
            {next.map((item) => (
              <li key={item.id}>
                <a className="row" href={`#/${item.conference}/${item.tab}`}>
                  <span><strong>{item.title}</strong><small>{nameOf(item.conference)}</small></span>
                  <span className={item.date < now ? "when late" : "when"}>{formatShort(item.date)}<small>{relativeDay(item.date)}</small></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MonthCalendar data={data} start={upcoming[0]?.start_date ?? now} hebrewDays={!user.hideHebrewDays} onToggle={() => void toggleHebrewDays()} />

      {past.length > 0 && (
        <section>
          <h2>כנסים קודמים</h2>
          <ul className="rows">
            {past.map((c) => (
              <li key={c.id}><a className="row" href={`#/${c.id}`}><strong>{c.name}</strong><span className="when">{formatShort(c.start_date)}</span></a></li>
            ))}
          </ul>
        </section>
      )}
      <BackupSection store={store} user={user} reload={reload} />
      {adding && <ConferenceForm store={store} user={user} run={run} onClose={() => setAdding(false)} />}
    </main>
  );
}

function ConferenceCard({ conference: c, data }: { conference: Conference; data: Data }) {
  const now = today();
  const tasks = data.tasks.filter((t) => t.conference_id === c.id);
  const days = daysBetween(now, c.start_date);
  return (
    <a className="card" href={`#/${c.id}`}>
      <span className="count">{days > 0 ? <><b>{days}</b> ימים</> : <b className="live">עכשיו</b>}</span>
      <span>
        <strong className="card-name"><bdi>{c.name}</bdi></strong>
        <span>{formatRange(c.start_date, c.end_date)}</span>
        <span>{[c.city, c.country].filter(Boolean).join(", ")}</span>
        {tasks.length > 0 && <span>{tasks.filter((t) => t.done).length} מתוך {tasks.length} הכנות הושלמו</span>}
      </span>
    </a>
  );
}

function MonthCalendar({ data, start, hebrewDays, onToggle }: { data: Data; start: string; hebrewDays: boolean; onToggle: () => void }) {
  const [month, setMonth] = useState(start);
  const now = today();
  return (
    <section>
      <div className="month-head">
        <button aria-label="החודש הקודם" onClick={() => setMonth(addMonths(month, -1))}>›</button>
        <h2>{formatMonth(month)}</h2>
        <button aria-label="החודש הבא" onClick={() => setMonth(addMonths(month, 1))}>‹</button>
      </div>
      <div className="month">
        {["א", "ב", "ג", "ד", "ה", "ו", "ש"].map((d) => <span key={d} className="dow">{d}</span>)}
        {monthGrid(month).map((day) => {
          const conference = data.conferences.find((c) => c.start_date <= day && c.end_date >= day);
          const events = eventsOn(day, data.events);
          const target = conference?.id ?? events[0]?.conference_id;
          const kinds = [...new Set(events.map((e) => (e.kind === "deadline" ? "deadline" : e.kind === "travel" ? "travel" : "happening")))];
          const special = hebrewDays ? hebrewDay(day) : null;
          const className = ["day", special?.kind, conference && "in-conf", day === now && "today", day.slice(0, 7) !== month.slice(0, 7) && "outside"].filter(Boolean).join(" ");
          const label = [formatShort(day), special?.name, conference?.name, ...events.map((e) => e.title)].filter(Boolean).join(", ");
          const content = <>{Number(day.slice(8))}{special?.short && <small>{special.short}</small>}<span className="dots">{kinds.map((k) => <i key={k} className={k} />)}</span></>;
          return target
            ? <a key={day} className={className} aria-label={label} href={`#/${target}/schedule`}>{content}</a>
            : <span key={day} className={className} title={special?.name}>{content}</span>;
        })}
      </div>
      <p className="legend"><i className="conf" /> כנס <i className="deadline" /> מועד אחרון <i className="travel" /> נסיעה <i className="happening" /> אירוע{hebrewDays && <><i className="holy" /> שבת וחג <i className="eve" /> ערב שבת וחג</>}</p>
      <label className="check"><input type="checkbox" checked={hebrewDays} onChange={onToggle} />סימון שבתות וחגים</label>
    </section>
  );
}
