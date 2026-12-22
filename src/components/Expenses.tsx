import { useState } from "react";
import { formatShort } from "../lib/dates";
import { CURRENCIES, fetchRate, inShekels, money, totals } from "../lib/expenses";
import { openFile, removeFiles, saveFile, takeFiles } from "../lib/files";
import type { Store, User } from "../lib/store";
import { EXPENSE_CATEGORIES, PAID_BY, type Conference, type Draft, type Expense, type ExpenseCategory, type SavedForm, type StoredFile } from "../lib/types";
import type { Run } from "../useData";
import { useCropper } from "./Cropper";
import { Dialog } from "./Dialog";
import { NAME_KEY } from "./Reports";

type Props = { store: Store; user: User; run: Run; conference: Conference; expenses: Expense[]; files: StoredFile[]; forms: SavedForm[] };

export function Expenses({ store, user, run, conference, expenses, files, forms }: Props) {
  const reporter = forms.find((f) => f.kind === "expenses")?.data.name || forms.find((f) => f.kind === "request")?.data.name
    || localStorage.getItem(NAME_KEY) || "";
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const sum = totals(expenses);
  const gaps = [
    sum.missingRate && `בלי שער ולכן לא בסכום: ${sum.missingRate}`,
    sum.missingReceipt && `בלי קבלה: ${sum.missingReceipt}`,
  ].filter(Boolean).join(", ");

  return (
    <section>
      <h2>הוצאות</h2>
      {expenses.length > 0 ? (
        <>
          <dl className="sums">
            <div><dt>להחזר אליי</dt><dd>{money(sum.mine)}</dd></div>
            <div><dt>{PAID_BY.institute}</dt><dd>{money(sum.institute)}</dd></div>
            <div><dt>סך הכול</dt><dd>{money(sum.all)}</dd></div>
          </dl>
          {sum.other > 0 && <p className="hint">שולם על ידי אחרים: {money(sum.other)}. נכלל בסך הכול, ולא בהחזר.</p>}
          {gaps && <p className="late">{gaps}</p>}
          <div className="actions">
            <button className="primary" onClick={() => setEditing("new")}>הוספת הוצאה</button>
            <a className="button" href={`#/${conference.id}/expense-form`}>טופס המוסד</a>
            <a className="button" href={`#/${conference.id}/expense-report`}>דו״ח פשוט</a>
          </div>
          <ul className="rows">
            {expenses.map((e) => {
              const shekels = inShekels(e);
              return (
                <li key={e.id}>
                  <button className="row" onClick={() => setEditing(e)}>
                    <span>
                      <strong>{e.description || EXPENSE_CATEGORIES[e.category]}</strong>
                      <small>{formatShort(e.date)}, {EXPENSE_CATEGORIES[e.category]}{e.receipt_id ? "" : ", אין קבלה"}</small>
                    </span>
                    <span className="when">{money(e.amount, e.currency)}{e.currency !== "ILS" && <small>{shekels === null ? "חסר שער" : money(shekels)}</small>}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          <p className="empty">מצלמים קבלה, רושמים סכום ומטבע, והדו״ח נבנה לבד עם המרה לשקלים.</p>
          <button className="primary" onClick={() => setEditing("new")}>הוספת הוצאה</button>
        </>
      )}
      <a href={`#/${conference.id}/trip-report`}>דו״ח נסיעה</a>
      {editing && (
        <ExpenseForm store={store} user={user} run={run} conference={conference} reporter={reporter}
          expense={editing === "new" ? undefined : editing} last={expenses.at(-1)}
          receipt={editing === "new" ? undefined : files.find((f) => f.id === editing.receipt_id)}
          onClose={() => setEditing(null)} />
      )}
    </section>
  );
}

type FormProps = {
  store: Store; user: User; run: Run; conference: Conference; reporter: string;
  expense?: Expense; last?: Expense; receipt?: StoredFile; onClose: () => void;
};

function ExpenseForm({ store, user, run, conference, reporter, expense, last, receipt, onClose }: FormProps) {
  const [date, setDate] = useState(expense?.date ?? last?.date ?? conference.start_date);
  const [currency, setCurrency] = useState(expense?.currency ?? last?.currency ?? "ILS");
  const [rate, setRate] = useState(expense?.rate ? String(expense.rate) : "");
  const [rateNote, setRateNote] = useState("");
  const [paidBy, setPaidBy] = useState<Expense["paid_by"]>(expense?.paid_by ?? "me");
  const [photo, setPhoto] = useState<File>();
  const [crop, cropScreen] = useCropper();

  async function findRate() {
    setRateNote("מחפש שער…");
    try {
      setRate(String(await fetchRate(currency, date)));
      setRateNote("שער ייחוס לתאריך הזה. אפשר לתקן לפי חיוב האשראי.");
    } catch {
      setRateNote("לא נמצא שער. אפשר לרשום אותו ידנית.");
    }
  }
  async function pick(input: HTMLInputElement) {
    const [chosen] = await crop(takeFiles(input));
    if (chosen) setPhoto(chosen);
  }

  function submit(form: FormData) {
    const fields: Draft<Expense> = {
      conference_id: conference.id, date, currency,
      category: form.get("category") as ExpenseCategory,
      description: String(form.get("description")).trim(),
      amount: Number(form.get("amount")),
      rate: currency === "ILS" || !rate ? null : Number(rate),
      paid_by: paidBy,
      receipt_id: receipt?.id ?? null,
    };
    // Sent only when needed, so other expenses can be saved before the database update too.
    if (paidBy === "other") fields.payer_name = String(form.get("payer_name")).trim();
    else if (expense?.payer_name) fields.payer_name = "";
    return run(async () => {
      const added = photo && await saveFile(store, user, photo, { conference_id: conference.id, category: "receipt" });
      if (added) fields.receipt_id = added.id;
      try {
        if (expense) await store.update("expenses", expense.id, fields);
        else await store.insert("expenses", [fields]);
      } catch (error) {
        if (added) await removeFiles(store, [added]).catch(() => {});
        throw error;
      }
      if (added && receipt) await removeFiles(store, [receipt]);
    });
  }

  return (
    <>
    <Dialog title={expense ? "עריכת הוצאה" : "הוצאה חדשה"} onClose={onClose} onSubmit={submit}
      onDelete={expense && {
        confirm: "למחוק את ההוצאה ואת הקבלה שלה?",
        run: () => run(async () => {
          await store.remove("expenses", expense.id);
          if (receipt) await removeFiles(store, [receipt]);
        }),
      }}>
      <div className="pair">
        <label className="button file-pick">צילום קבלה<input type="file" accept="image/*" capture="environment" onChange={(e) => void pick(e.target)} /></label>
        <label className="button file-pick">בחירת קובץ<input type="file" accept="image/*,application/pdf" onChange={(e) => void pick(e.target)} /></label>
      </div>
      {photo ? <p className="hint">קבלה חדשה: <bdi>{photo.name}</bdi></p>
        : receipt ? <button type="button" onClick={() => openFile(store, run, receipt)}>הצגת הקבלה השמורה</button>
        : <p className="hint">אחרי הצילום או הבחירה ייפתח מסך לחיתוך התמונה.</p>}
      <div className="pair">
        <label>סכום<input name="amount" type="number" inputMode="decimal" min="0" step="0.01" dir="ltr" defaultValue={expense?.amount} required /></label>
        <label>מטבע
          <select dir="ltr" value={currency} onChange={(e) => { setCurrency(e.target.value); setRate(""); setRateNote(""); }}>
            {[...new Set([currency, ...CURRENCIES])].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <label>תאריך<input type="date" value={date} onChange={(e) => { setDate(e.target.value); setRateNote(""); }} required /></label>
      {currency !== "ILS" && (
        <>
          <div className="pair rate">
            <label><span>שקלים ל־1 <bdi>{currency}</bdi></span><input type="number" inputMode="decimal" min="0.000001" step="0.000001" dir="ltr" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
            <button type="button" disabled={!date} onClick={() => void findRate()}>שער לפי התאריך</button>
          </div>
          {rateNote && <p className="hint" role="status">{rateNote}</p>}
        </>
      )}
      <label>סוג
        <select name="category" defaultValue={expense?.category ?? "food"}>
          {Object.entries(EXPENSE_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>פירוט<input name="description" defaultValue={expense?.description} /></label>
      <p className="hint">בלינה ובהשכרת רכב כדאי לרשום תאריכים ומספר לילות או ימים. הם מופיעים בטופס המוסד.</p>
      <label>מי שילם
        <select name="paid_by" value={paidBy} onChange={(e) => setPaidBy(e.target.value as Expense["paid_by"])}>
          {Object.entries(PAID_BY).map(([id, label]) => <option key={id} value={id}>{id === "me" && reporter ? reporter : label}</option>)}
        </select>
      </label>
      {paidBy === "other" && <label>שם המשלם/ת<input name="payer_name" dir="auto" defaultValue={expense?.payer_name} required /></label>}
    </Dialog>
    {cropScreen}
    </>
  );
}
