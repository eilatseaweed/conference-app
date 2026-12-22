import { useCallback, useState, type ReactNode } from "react";
import { formatRange, formatShort } from "../lib/dates";
import { inShekels, money, payer, toCsv, totals } from "../lib/expenses";
import type { Store } from "../lib/store";
import { EXPENSE_CATEGORIES, PAID_BY, type Conference, type Expense, type StoredFile } from "../lib/types";
import type { Data } from "../useData";
import { isPdf, isPhoto, Media, PdfMedia } from "./Media";

type Props = { store: Store; conference: Conference; data: Data };
export const NAME_KEY = "conf:report-name";

export const savedName = () => localStorage.getItem(NAME_KEY) ?? "";

/** The name shows in the header, and next to the expenses the traveller paid. */
export function Report({ title, conference: c, back, actions, waiting = 0, name, onName, children }: { title: string; conference: Conference; back: string; actions?: ReactNode; waiting?: number; name: string; onName: (name: string) => void; children: ReactNode }) {
  return (
    <main className="page report">
      <div className="no-print report-tools">
        <a href={`#/${c.id}/${back}`}>חזרה</a>
        <label>שם בכותרת הדו״ח<input value={name} onChange={(e) => { onName(e.target.value); localStorage.setItem(NAME_KEY, e.target.value); }} /></label>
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
export function ExpenseTable({ expenses, reporter }: { expenses: Expense[]; reporter: string }) {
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
                <td><bdi>{payer(e, reporter)}</bdi></td>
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
  const [name, setName] = useState(savedName);
  const { waiting, onSettled } = useReceipts(expenses, files);

  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(expenses, name)], { type: "text/csv;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `expenses-${conference.start_date}.csv` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <Report title="דו״ח הוצאות נסיעה" conference={conference} back="expenses" waiting={waiting} name={name} onName={setName}
      actions={<button onClick={download}>הורדה לאקסל</button>}>
      {sum.missingRate > 0 && <p className="late">הוצאות בלי שער, שאינן כלולות בסכומים: {sum.missingRate}</p>}
      <ExpenseTable expenses={expenses} reporter={name} />
      <section>
        <h2>סיכום</h2>
        <table className="summary"><tbody>
          {sum.categories.map((c) => <tr key={c.category}><td>{EXPENSE_CATEGORIES[c.category]}</td><td>{money(c.total)}</td></tr>)}
          <tr className="total"><td>סך הכול</td><td>{money(sum.all)}</td></tr>
          {sum.institute > 0 && <tr><td>{PAID_BY.institute}</td><td>{money(sum.institute)}</td></tr>}
          {sum.other > 0 && <tr><td>שולם על ידי אחרים</td><td>{money(sum.other)}</td></tr>}
          <tr className="total"><td>להחזר ל{name.trim() ? <bdi>{name.trim()}</bdi> : "נוסע/ת"}</td><td>{money(sum.mine)}</td></tr>
        </tbody></table>
      </section>
      <Receipts store={store} expenses={expenses} files={files} onSettled={onSettled} />
    </Report>
  );
}
