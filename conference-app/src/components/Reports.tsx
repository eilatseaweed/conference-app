import { useCallback, useState, type ReactNode } from "react";
import { byTopic, contacts } from "../lib/captures";
import { formatDate, formatRange, formatShort } from "../lib/dates";
import { inShekels, money, toCsv, totals } from "../lib/expenses";
import { safeUrl } from "../lib/schedule";
import type { Store } from "../lib/store";
import { CAPTURE_KINDS, EXPENSE_CATEGORIES, PAID_BY, type Conference, type Expense, type StoredFile } from "../lib/types";
import type { Data } from "../useData";
import { isPdf, isPhoto, Media, PdfMedia } from "./Media";

type Props = { store: Store; conference: Conference; data: Data };
export const NAME_KEY = "conf:report-name";

function Report({ title, conference: c, back, actions, waiting = 0, children }: { title: string; conference: Conference; back: string; actions?: ReactNode; waiting?: number; children: ReactNode }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  return (
    <main className="page report">
      <div className="no-print report-tools">
        <a href={`#/${c.id}/${back}`}>חזרה</a>
        <label>שם בכותרת הדו״ח<input value={name} onChange={(e) => { setName(e.target.value); localStorage.setItem(NAME_KEY, e.target.value); }} /></label>
        <div className="actions"><PrintButton waiting={waiting} />{actions}</div>
      </div>
      <header>
        <h1>{title}</h1>
        <p><strong><bdi>{c.name}</bdi></strong>, {formatRange(c.start_date, c.end_date)}</p>
        <p><bdi>{[c.city, c.country].filter(Boolean).join(", ")}</bdi></p>
        {name && <p>{name}</p>}
      </header>
      {children}
    </main>
  );
}

/** Printing waits for the receipts, because the page would otherwise be saved without them. */
export function PrintButton({ waiting }: { waiting: number }) {
  return (
    <button className="primary" disabled={waiting > 0} onClick={() => print()}>
      {waiting > 0 ? `הקבצים נטענים, נשארו ${waiting}` : "שמירה כ־PDF או הדפסה"}
    </button>
  );
}

const shown = (f: StoredFile) => isPhoto(f) || isPdf(f);
/** How many receipts are still loading, and the callback that counts them. */
export function useReceipts(expenses: Expense[], files: StoredFile[], report?: StoredFile) {
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const onSettled = useCallback((id: string) => setSettled((before) => (before.has(id) ? before : new Set(before).add(id))), []);
  const waiting = files.filter((f) => shown(f) && !settled.has(f.id) && (f === report || expenses.some((e) => e.receipt_id === f.id))).length;
  return { waiting, onSettled };
}

/** Numbered in list order; the receipts below use the same numbers. */
export function ExpenseTable({ expenses }: { expenses: Expense[] }) {
  const foreign = expenses.some((e) => e.currency !== "ILS");
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>מס׳</th><th>תאריך</th><th>פירוט</th><th>סכום</th>{foreign && <><th>שער</th><th>בש״ח</th></>}<th>שילם</th></tr></thead>
        <tbody>
          {expenses.map((e, i) => {
            const shekels = inShekels(e);
            return (
              <tr key={e.id}>
                <td>{i + 1}</td><td className="nowrap">{formatShort(e.date)}</td>
                <td>{EXPENSE_CATEGORIES[e.category]}{e.description && `: ${e.description}`}</td>
                <td className="nowrap">{money(e.amount, e.currency)}</td>
                {foreign && <td>{e.currency === "ILS" ? "" : (e.rate ?? "חסר")}</td>}
                {foreign && <td className="nowrap">{shekels === null ? "" : money(shekels)}</td>}
                <td>{e.paid_by === "me" ? "אני" : "המוסד"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Receipts({ store, expenses, files, onSettled }: { store: Store; expenses: Expense[]; files: StoredFile[]; onSettled: (id: string) => void }) {
  const receipts = expenses.map((e, i) => ({ number: i + 1, expense: e, file: files.find((f) => f.id === e.receipt_id) }));
  return (
    <section>
      <h2>קבלות</h2>
      {receipts.map(({ number, expense, file }) => (
        <figure key={expense.id} className="receipt">
          <figcaption>{number}. {expense.description || EXPENSE_CATEGORIES[expense.category]}, {money(expense.amount, expense.currency)}
            {!file ? ": אין קבלה" : !shown(file) && <>: קובץ נפרד, <bdi>{file.name}</bdi></>}</figcaption>
          {file && isPhoto(file) && <Media store={store} file={file} alt={`קבלה ${number}`} onSettled={() => onSettled(file.id)} />}
          {file && isPdf(file) && <PdfMedia store={store} file={file} alt={`קבלה ${number}`} onSettled={() => onSettled(file.id)} />}
        </figure>
      ))}
    </section>
  );
}

export function ExpenseReport({ store, conference, data }: Props) {
  const { expenses, files } = data;
  const sum = totals(expenses);
  const { waiting, onSettled } = useReceipts(expenses, files);

  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(expenses)], { type: "text/csv;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `expenses-${conference.start_date}.csv` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <Report title="דו״ח הוצאות נסיעה" conference={conference} back="expenses" waiting={waiting}
      actions={<button onClick={download}>הורדה לאקסל</button>}>
      {sum.missingRate > 0 && <p className="late">הוצאות בלי שער, שאינן כלולות בסכומים: {sum.missingRate}</p>}
      <ExpenseTable expenses={expenses} />
      <section>
        <h2>סיכום</h2>
        <table className="summary"><tbody>
          {sum.categories.map((c) => <tr key={c.category}><td>{EXPENSE_CATEGORIES[c.category]}</td><td>{money(c.total)}</td></tr>)}
          <tr className="total"><td>סך הכול</td><td>{money(sum.all)}</td></tr>
          {sum.institute > 0 && <tr><td>{PAID_BY.institute}</td><td>{money(sum.institute)}</td></tr>}
          <tr className="total"><td>להחזר לנוסע/ת</td><td>{money(sum.mine)}</td></tr>
        </tbody></table>
      </section>
      <Receipts store={store} expenses={expenses} files={files} onSettled={onSettled} />
    </Report>
  );
}

export function SummaryReport({ store, conference, data }: Props) {
  const { captures, files } = data;
  const people = contacts(captures);
  return (
    <Report title="דו״ח מסכם" conference={conference} back="captures">
      {!captures.length && <p className="empty">עוד אין תיעוד לסכם.</p>}
      {byTopic(captures).map(({ topic, items }) => (
        <section key={topic}>
          <h2>{topic}</h2>
          {items.map((c) => {
            const link = safeUrl(c.link);
            const own = files.filter((f) => f.capture_id === c.id);
            return (
              <article key={c.id}>
                <h3>{c.important && "★ "}<bdi>{c.title}</bdi></h3>
                <p className="hint">{[CAPTURE_KINDS[c.kind], formatDate(c.date), c.people, c.affiliation].filter(Boolean).map((part, i) => <span key={i}>{i > 0 && ", "}<bdi>{part}</bdi></span>)}</p>
                {c.notes && <p className="pre" dir="auto">{c.notes}</p>}
                {link && <p><a href={link} target="_blank" rel="noreferrer"><bdi>{c.link}</bdi></a></p>}
                <div className="photos">{own.filter(isPhoto).map((f) => <Media key={f.id} store={store} file={f} alt={c.title} />)}</div>
                {own.some((f) => !isPhoto(f)) && <p className="hint">יש הקלטה שמורה באפליקציה.</p>}
              </article>
            );
          })}
        </section>
      ))}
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
