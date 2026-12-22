import { useState, type ReactNode } from "react";
import { daysBetween, today } from "../lib/dates";
import { draftExpenseForm, formTotals, ISRAEL_LINES, scopeOf, type ExpenseForm, type LineKey, type Scope } from "../lib/expenseForm";
import { fetchRate, money } from "../lib/expenses";
import { dayRate, type Institution, type TravelRequest } from "../lib/request";
import type { Store } from "../lib/store";
import type { Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { ExpenseTable, NAME_KEY, PrintButton, Receipts, useReceipts } from "./Reports";
import { Fill, numeric, Signature, sum, usePageTitle } from "./TravelRequest";
import { useSavedForm } from "./useSavedForm";

type Props = { store: Store; run: Run; conference: Conference; data: Data };

export function ExpenseFormTab(props: Props) {
  const institution = props.data.institutions[0]?.data;
  if (!institution) return (
    <section>
      <h2>דו״ח הוצאות של המוסד</h2>
      <p className="empty">קודם צריך לטעון את קובץ הגדרות המוסד, פעם אחת, <a href={`#/${props.conference.id}/request`}>בלשונית בקשת נסיעה</a>.</p>
    </section>
  );
  return <Editor {...props} institution={institution} />;
}

const ISRAEL_TITLE = "דו״ח הוצאות נסיעה בארץ";

function Editor({ store, run, conference, data, institution }: Props & { institution: Institution }) {
  const { rates } = institution;
  const request = data.forms.find((f) => f.kind === "request")?.data as TravelRequest | undefined;
  const { form, change, save, status } = useSavedForm({
    store, run, conferenceId: conference.id, kind: "expenses",
    existing: data.forms.find((f) => f.kind === "expenses"),
    draft: () => draftExpenseForm(conference, data.events, rates, localStorage.getItem(NAME_KEY) ?? "", request),
  });
  const [rateNote, setRateNote] = useState("");
  const scope = scopeOf(form, conference.country);
  const abroad = scope === "abroad";
  const totals = formTotals(form, data.expenses, scope);
  const suggested = dayRate({ country: conference.country, lodging: "receipts" }, rates);

  async function findRate() {
    setRateNote("מחפש שער…");
    try {
      change({ usdRate: String(await fetchRate("USD", form.to < today() ? form.to : undefined)) });
      setRateNote("שער ייחוס ליום החזרה. אפשר לתקן לפי דרישת הנהלת החשבונות.");
    } catch {
      setRateNote("לא נמצא שער. אפשר לרשום אותו ידנית.");
    }
  }
  const text = (label: string, key: keyof ExpenseForm, extra: { ltr?: boolean; required?: boolean } = {}) => (
    <label>{label}<input dir={extra.ltr ? "ltr" : "auto"} required={extra.required} value={form[key]} onChange={(e) => change({ [key]: e.target.value })} /></label>
  );
  const number = (label: string, key: keyof ExpenseForm, step = "0.01") => (
    <label>{label}<input type="number" inputMode="decimal" min="0" step={step} dir="ltr" value={form[key] ?? ""} onChange={(e) => change({ [key]: e.target.value })} /></label>
  );

  return (
    <form className="request" onSubmit={(e) => { e.preventDefault(); void save().then((ok) => { if (ok) location.hash = `#/${conference.id}/expense-document`; }); }}>
      <section>
        <a href={`#/${conference.id}/expenses`}>חזרה להוצאות</a>
        <h2>{abroad ? institution.expenseForm.title : ISRAEL_TITLE}</h2>
        <label>סוג הנסיעה
          <select value={scope} onChange={(e) => change({ scope: e.target.value as Scope })}>
            <option value="abroad">נסיעה לחו״ל</option>
            <option value="israel">נסיעה בארץ</option>
          </select>
        </label>
        <p className="hint">{abroad ? institution.expenseForm.hint : "בנסיעה בארץ הדו״ח בשקלים, לפי הקבלות ובלי אש״ל יומי. תעריפי המוסד השמורים הם לחו״ל בלבד."}</p>
        <p className="hint">ההוצאות והקבלות נלקחות מהרשימה. כאן משלימים רק את מה שחסר, ומה שנשאר ריק לא יופיע בדו״ח.</p>
        {text("שם הנוסע/ת", "name", { required: true })}
        {text("תעודת זהות", "idNumber", { ltr: true })}
        <div className="pair">{text("תקציב לחיוב", "budgetItem")}{text("מספר דרישה במערכת", "requisition", { ltr: true })}</div>
        {number("סה״כ הדרישה במערכת, בש״ח", "requisitionTotal")}
        <div className="pair">
          <label>תאריך יציאה<input type="date" value={form.from} required onChange={(e) => change({ from: e.target.value })} /></label>
          <label>תאריך חזרה<input type="date" value={form.to} min={form.from} required onChange={(e) => change({ to: e.target.value })} /></label>
        </div>
        <label>יעד ומטרת הנסיעה<textarea rows={2} dir="auto" value={form.purpose} required onChange={(e) => change({ purpose: e.target.value })} /></label>
      </section>

      {abroad ? <section>
        <h3>אש״ל</h3>
        <div className="pair">{number("ימי אש״ל", "days", "0.5")}{number("דולר ליום", "dayRate")}</div>
        <p className="hint">{suggested !== null && `לפי הטבלה: עד ${suggested}$ ליום. `}כולל ימי המראה ונחיתה בהתאם לשעות.</p>
        <p className="hint">אם לא מבקשים אש״ל, למשל כי היה אוכל בכנס, מוחקים את מספר הימים.</p>
        {Number(form.from.slice(0, 4)) !== rates.year && <p className="late">התעריפים השמורים הם לשנת {rates.year}, והנסיעה ב־{form.from.slice(0, 4)}.</p>}
        <details>
          <summary>לינה בלי קבלות, באישור מראש בלבד</summary>
          <div className="pair">{number("מספר ימים", "noReceiptNights", "1")}{number("דולר ליממה", "noReceiptRate")}</div>
        </details>
        <div className="pair rate">
          {number("שקלים ל־1 דולר", "usdRate", "0.0001")}
          <button type="button" onClick={() => void findRate()}>שער ליום החזרה</button>
        </div>
        {rateNote && <p className="hint" role="status">{rateNote}</p>}
        {number("מקדמה שהתקבלה לפני הנסיעה, בדולרים", "advance")}
      </section> : <section>{number("מקדמה שהתקבלה לפני הנסיעה, בש״ח", "advanceIls")}</section>}

      <section>
        <h3>סיכום</h3>
        {totals.mealsLeftOut > 0 && <p className="late">הוצאות אוכל שלא נכללו, כי האש״ל כבר מכסה אותן: {totals.mealsLeftOut}</p>}
        {totals.missingRate > 0 && <p className="late">הוצאות בלי שער, שלא נכללו: {totals.missingRate}. <a href={`#/${conference.id}/expenses`}>להשלמה</a></p>}
        {totals.needsUsdRate && <p className="late">חסר שער דולר, ולכן האש״ל והמקדמה לא מחושבים בשקלים.</p>}
        <dl className="sums">
          <div><dt>סה״כ הנסיעה</dt><dd>{money(totals.total)}</dd></div>
          <div><dt>מקדמה</dt><dd>{money(totals.advance)}</dd></div>
          <div><dt>{totals.balance < 0 ? "להחזיר למוסד" : "לקבל"}</dt><dd>{money(Math.abs(totals.balance))}</dd></div>
        </dl>
        <Signature value={form.signature} onChange={(signature) => change({ signature, signedOn: signature ? today() : "" })} label="חתימה על הדו״ח" />
        <p className="hint">אפשר גם להשאיר ריק ולחתום על הדף. שינוי בטופס מוחק את החתימה.</p>
      </section>
      <div className="actions save-bar"><button className="primary">תצוגה ושמירה כ־PDF</button><span className="hint" role="status">{status}</span></div>
    </form>
  );
}

export function ExpenseFormDocument({ store, conference, data }: Omit<Props, "run">) {
  const institution = data.institutions[0]?.data;
  const form = data.forms.find((f) => f.kind === "expenses")?.data as ExpenseForm | undefined;
  usePageTitle(`דוח הוצאות ${conference.name} ${form?.name ?? ""}`.trim());
  const { waiting, onSettled } = useReceipts(data.expenses, data.files);
  const back = <a href={`#/${conference.id}/expense-form`}>חזרה לעריכה</a>;
  if (!institution || !form) return <main className="page">{back}<p className="empty">עוד אין טופס שמור.</p></main>;
  const { expenseForm: texts } = institution;
  const scope = scopeOf(form, conference.country);
  const abroad = scope === "abroad";
  const t = formTotals(form, data.expenses, scope);
  const requisition = Number(form.requisitionTotal);
  const label = (key: LineKey) => (abroad ? texts.lines[key === "food" ? "other" : key] : ISRAEL_LINES[key]);

  // Only what was filled in is shown, so the foreign currency columns appear only when something uses them.
  const advanceUsd = abroad ? Number(form.advance) : 0;
  const foreign = t.allowanceUsd > 0 || t.noReceiptUsd > 0 || advanceUsd > 0 || Object.values(t.lines).flat().some((a) => a.currency !== "ILS");
  const row = (key: string, name: ReactNode, shekels: string, amount = "", rate: number | string | null = "") => (
    <tr key={key}><td>{name}</td>{foreign && <><td className="nowrap">{amount}</td><td>{rate}</td></>}<td className="nowrap">{shekels}</td></tr>
  );
  const line = (key: LineKey) => t.lines[key].map((a, i) => row(`${key}${i}`,
    <>{i === 0 && label(key)}<small>{a.items.map((n) => `${n}. ${data.expenses[n - 1]!.description || "ללא פירוט"}`).join("; ")}</small></>,
    money(a.shekels), a.currency === "ILS" ? "" : money(a.amount, a.currency), a.rate));
  const usdLine = (name: string, days: string, rate: string, usd: number, shekels: number) => usd > 0
    && row(name, <>{name}<small>{days} ימים × {rate}$</small></>, shekels > 0 ? money(shekels) : "", `${sum(usd)}$`, form.usdRate);
  const field = (name: string, value: string | number) => value !== "" && <>{name}: <Fill>{value}</Fill> </>;
  const balanceParts = ["הוצאות ששולמו על ידי הנוסע", t.allowanceUsd > 0 && "אש״ל"].filter(Boolean).join(" ו");
  const paidByInstitute = data.expenses.some((e) => e.paid_by === "institute");

  return (
    <main className="page form-doc">
      <div className="no-print report-tools">{back}<div className="actions"><PrintButton waiting={waiting} /></div></div>
      <header><img src={institution.logo} alt={institution.name} /><p>{institution.name}{abroad && <><br /><small>{texts.reference}</small></>}</p></header>
      <h1>{abroad ? texts.title : ISRAEL_TITLE}</h1>
      <p>{field("שם הנוסע", form.name)}{field("ת״ז", form.idNumber)}{field("תקציב לחיוב", form.budgetItem)}</p>
      {(form.requisition || requisition > 0) && <p>{field("מספר דרישה במערכת", form.requisition)}{field("סה״כ הדרישה במערכת", requisition ? money(requisition) : "")}</p>}
      <p>{field("תאריך יציאה", numeric(form.from))}{field("תאריך חזרה", numeric(form.to))}{field("סה״כ ימים", form.to >= form.from ? daysBetween(form.from, form.to) + 1 : "")}</p>
      <p>{field("יעד ומטרת הנסיעה", form.purpose)}</p>
      <table>
        <thead><tr><th>סעיף</th>{foreign && <><th>עלות במט״ח</th><th>שער</th></>}<th>עלות בש״ח</th></tr></thead>
        <tbody>
          {line("flight")}{line("domesticFlight")}{line("fees")}{line("lodging")}
          {usdLine(texts.lines.lodgingNoReceipts, form.noReceiptNights, form.noReceiptRate, t.noReceiptUsd, t.noReceipt)}
          {usdLine(texts.lines.allowance, form.days, form.dayRate, t.allowanceUsd, t.allowance)}
          {line("car")}{line("carInsurance")}{line("fuel")}{line("conference")}{line("phone")}{line("local")}{line("food")}{line("other")}
          <tr className="total"><td colSpan={foreign ? 3 : 1}>סה״כ</td><td className="nowrap">{money(t.total)}</td></tr>
          {requisition > 0 && row("requisition", "סה״כ שוריין במערכת, דרישה", money(requisition))}
          {requisition > 0 && row("left", "יתרת ניצול התקציב לאחר רישום הדו״ח", money(requisition - t.total))}
          {(advanceUsd > 0 || t.advance > 0) && row("advance", "התקבל לפני הנסיעה", t.advance ? money(t.advance) : "", advanceUsd > 0 ? `${sum(advanceUsd)}$` : "", advanceUsd > 0 ? form.usdRate : "")}
          <tr className="total"><td colSpan={foreign ? 3 : 1}>יתרה {t.balance < 0 ? "לשלם למוסד" : "לקבל"}</td><td className="nowrap">{money(Math.abs(t.balance))}</td></tr>
        </tbody>
      </table>
      {(t.missingRate > 0 || t.needsUsdRate) && <p className="late">הטופס חסר: יש סכומים בלי שער המרה.</p>}
      <p className="hint">היתרה כוללת {balanceParts}{t.advance > 0 && ", פחות המקדמה"}.{paidByInstitute && " הוצאות שהמוסד שילם ישירות נכללות רק בסה״כ."}</p>
      <div className="sign-row"><span>חתימה: {form.signature ? <img src={form.signature} alt="חתימה" /> : <Fill />}</span><span>תאריך: <Fill>{form.signedOn && numeric(form.signedOn)}</Fill></span><span>{texts.approval}: <Fill /></span></div>
      <div className="attachment">
        <h2>פירוט ההוצאות</h2>
        <ExpenseTable expenses={data.expenses} />
        <Receipts store={store} expenses={data.expenses} files={data.files} onSettled={onSettled} />
      </div>
    </main>
  );
}
