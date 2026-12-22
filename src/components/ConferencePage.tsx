import { useState } from "react";
import { formatRange, relativeDay, today } from "../lib/dates";
import { safeUrl } from "../lib/schedule";
import type { Store, User } from "../lib/store";
import type { ConfEvent, Conference, StoredFile, Task } from "../lib/types";
import type { Run } from "../useData";
import { ConferenceForm } from "./ConferenceForm";
import { Files } from "./Files";
import { Schedule } from "./Schedule";
import { Tasks } from "./Tasks";

type Props = {
  store: Store; user: User; run: Run; conference: Conference; tab?: string;
  events: ConfEvent[]; tasks: Task[]; files: StoredFile[];
};

export function ConferencePage({ store, user, run, conference: c, tab = "schedule", events, tasks, files }: Props) {
  const [editing, setEditing] = useState(false);
  const website = safeUrl(c.website);
  const now = today();
  const status = c.start_date > now ? relativeDay(c.start_date) : c.end_date >= now ? "מתקיים עכשיו" : "הסתיים";
  const open = tasks.filter((t) => !t.done).length;
  const tabs = [["schedule", "לו״ז"], ["tasks", open ? `הכנות (${open})` : "הכנות"], ["files", "קבצים"]] as const;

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
      <nav className="tabs">
        {tabs.map(([id, label]) => (
          <a key={id} href={`#/${c.id}/${id}`} aria-current={tab === id ? "page" : undefined}>{label}</a>
        ))}
      </nav>
      {tab === "tasks" ? <Tasks store={store} run={run} conference={c} tasks={tasks} />
        : tab === "files" ? <Files store={store} user={user} run={run} conference={c} files={files} />
        : <Schedule store={store} run={run} conference={c} events={events} />}
      {editing && <ConferenceForm store={store} run={run} conference={c} files={files} onClose={() => setEditing(false)} />}
    </main>
  );
}
