import { useState } from "react";
import { formatShort, relativeDay, today } from "../lib/dates";
import type { Store } from "../lib/store";
import { TASK_CATEGORIES, type Conference, type Draft, type Task, type TaskCategory } from "../lib/types";
import type { Run } from "../useData";
import { Dialog } from "./Dialog";

type Props = { store: Store; run: Run; conference: Conference; tasks: Task[] };

export function Tasks({ store, run, conference, tasks }: Props) {
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const now = today();
  const isDone = (t: Task) => pending[t.id] ?? t.done;
  const done = tasks.filter(isDone).length;

  async function toggle(task: Task) {
    setPending((p) => ({ ...p, [task.id]: !isDone(task) }));
    await run(() => store.update("tasks", task.id, { done: !isDone(task) }));
    setPending(({ [task.id]: _, ...rest }) => rest);
  }

  return (
    <>
      {tasks.length > 0 && (
        <div className="progress">
          <progress value={done} max={tasks.length} aria-label="התקדמות ההכנות" />
          <span>{done} מתוך {tasks.length}</span>
        </div>
      )}
      {(Object.keys(TASK_CATEGORIES) as TaskCategory[]).map((category) => {
        const items = tasks.filter((t) => t.category === category);
        return items.length > 0 && (
          <section key={category}>
            <h2>{TASK_CATEGORIES[category]}</h2>
            <ul className="rows">
              {items.map((t) => (
                <li key={t.id} className={isDone(t) ? "task done" : "task"}>
                  <label><input type="checkbox" checked={isDone(t)} disabled={t.id in pending} onChange={() => void toggle(t)} /><span>{t.title}</span></label>
                  <button className={!isDone(t) && t.due_date && t.due_date < now ? "when late" : "when"} aria-label={`עריכת ${t.title}`} onClick={() => setEditing(t)}>
                    {t.due_date ? <>{formatShort(t.due_date)}{!isDone(t) && <small>{relativeDay(t.due_date)}</small>}</> : "עריכה"}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <button className="primary" onClick={() => setEditing("new")}>הוספת משימה</button>
      <p className="hint">התאריכים הם הצעה לפי מועד הכנס. לחיצה על תאריך משנה אותו.</p>
      {editing && <TaskForm store={store} run={run} conference={conference} task={editing === "new" ? undefined : editing}
        position={Math.max(0, ...tasks.map((t) => t.position + 1))} onClose={() => setEditing(null)} />}
    </>
  );
}

type FormProps = { store: Store; run: Run; conference: Conference; task?: Task; position: number; onClose: () => void };

function TaskForm({ store, run, conference, task, position, onClose }: FormProps) {
  function submit(form: FormData) {
    const fields = {
      title: String(form.get("title")).trim(),
      category: form.get("category") as TaskCategory,
      due_date: String(form.get("due_date")) || null,
    };
    const draft: Draft<Task> = { ...fields, conference_id: conference.id, done: false, position };
    return run(() => task ? store.update("tasks", task.id, fields) : store.insert("tasks", [draft]));
  }
  return (
    <Dialog title={task ? "עריכת משימה" : "משימה חדשה"} onClose={onClose} onSubmit={submit}
      onDelete={task && { confirm: `למחוק את ${task.title}?`, run: () => run(() => store.remove("tasks", task.id)) }}>
      <label>משימה<input name="title" defaultValue={task?.title} pattern=".*\S.*" required /></label>
      <label>קבוצה
        <select name="category" defaultValue={task?.category ?? "documents"}>
          {Object.entries(TASK_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>לביצוע עד<input name="due_date" type="date" defaultValue={task?.due_date ?? ""} /></label>
    </Dialog>
  );
}
