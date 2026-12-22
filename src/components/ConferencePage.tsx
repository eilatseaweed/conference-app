import { useEffect, useRef, useState } from "react";
import { formatRange, relativeDay, today } from "../lib/dates";
import { safeUrl } from "../lib/schedule";
import type { Store, User } from "../lib/store";
import type { Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { Captures } from "./Captures";
import { ConferenceForm } from "./ConferenceForm";
import { Destination } from "./Destination";
import { ExpenseFormDocument, ExpenseFormTab } from "./ExpenseForm";
import { Expenses } from "./Expenses";
import { Files } from "./Files";
import { ConferenceDiary } from "./Diary";
import { ExpenseReport } from "./Reports";
import { RequestDocument, RequestTab } from "./TravelRequest";
import { Schedule } from "./Schedule";
import { Tasks } from "./Tasks";
import { TripReportDocument, TripReportTab } from "./TripReport";

type Props = {
  store: Store; user: User; onUser: (user: User) => void; run: Run; conference: Conference; data: Data; tab?: string; item?: string;
};

export function ConferencePage({ store, user, onUser, run, conference: c, data, tab = "schedule", item }: Props) {
  const { events, tasks, files, expenses, captures, places } = data;
  const [editing, setEditing] = useState(false);
  const tabBar = useRef<HTMLElement>(null);
  useEffect(() => {
    tabBar.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);
  const website = safeUrl(c.website);
  const now = today();
  const status = c.start_date > now ? relativeDay(c.start_date) : c.end_date >= now ? "מתקיים עכשיו" : "הסתיים";
  const open = tasks.filter((t) => !t.done).length;
  const tabs = [["schedule", "לו״ז"], ["tasks", open ? `הכנות (${open})` : "הכנות"], ["files", "קבצים"], ["expenses", "הוצאות"], ["captures", "תיעוד"], ["destination", "יעד"], ["request", "בקשת נסיעה"]] as const;

  if (tab === "expense-report") return <ExpenseReport store={store} conference={c} data={data} />;
  if (tab === "request-form") return <RequestDocument store={store} user={user} run={run} conference={c} data={data} />;
  if (tab === "expense-document") return <ExpenseFormDocument store={store} user={user} run={run} conference={c} data={data} />;
  if (tab === "trip-document") return <TripReportDocument store={store} user={user} run={run} conference={c} data={data} />;
  if (tab === "summary-report") return <ConferenceDiary store={store} run={run} conference={c} data={data} />;

  return (
    <main className="page">
      <header className="conf-head">
        <div className="top"><a href="#">כל הכנסים</a><button className="quiet" onClick={() => setEditing(true)}>עריכה</button></div>
        <h1><bdi>{c.name}</bdi></h1>
        <p>{formatRange(c.start_date, c.end_date)}, {status}</p>
        {c.venue && <p><bdi>{c.venue}</bdi></p>}
        <p>{[c.city, c.country].filter(Boolean).join(", ")}</p>
        {c.notes && <p className="notes">{c.notes}</p>}
        {website && <a className="site" href={website} target="_blank" rel="noreferrer">לאתר הכנס</a>}
      </header>
      <nav className="tabs" ref={tabBar}>
        {tabs.map(([id, label]) => (
          <a key={id} href={`#/${c.id}/${id}`} aria-current={tab === id || (id === "expenses" && (tab === "expense-form" || tab === "trip-report")) ? "page" : undefined}>{label}</a>
        ))}
      </nav>
      {tab === "tasks" ? <Tasks store={store} run={run} conference={c} tasks={tasks} />
        : tab === "files" ? <Files store={store} user={user} run={run} conference={c} files={files} />
        : tab === "expenses" ? <Expenses store={store} user={user} run={run} conference={c} expenses={expenses} files={files} forms={data.forms} />
        : tab === "captures" ? <Captures store={store} user={user} run={run} conference={c} captures={captures} files={files} item={item} />
        : tab === "destination" ? <Destination store={store} run={run} conference={c} places={places} />
        : tab === "expense-form" ? <ExpenseFormTab store={store} run={run} conference={c} data={data} />
        : tab === "trip-report" ? <TripReportTab store={store} user={user} run={run} conference={c} data={data} />
        : tab === "request" ? <RequestTab store={store} user={user} onUser={onUser} run={run} conference={c} data={data} />
        : <Schedule store={store} user={user} run={run} conference={c} events={events} captures={captures} />}
      {editing && <ConferenceForm store={store} user={user} run={run} conference={c} files={files} onClose={() => setEditing(false)} />}
    </main>
  );
}
