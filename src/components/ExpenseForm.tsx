import { useState } from "react";
import { daysBetween, today } from "../lib/dates";
import { draftExpenseForm, formTotals, type Amount, type ExpenseForm } from "../lib/expenseForm";
import { fetchRate, money } from "../lib/expenses";
import { dayRate, type Institution, type TravelRequest } from "../lib/request";
import type { Store } from "../lib/store";
import type { Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { ExpenseTable, NAME_KEY, Receipts } from "./Reports";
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

function Editor({ store, run, conference, data, institution }: Props & { institution: Institution }) {
  const { rates } = institution;
  const request = data.forms.find((f) => f.kind === "request")?.data as TravelRequest | undefined;
  const { form, change, save, status } = useSavedForm({
    store, run, conferenceId: conference.id, kind: "expenses",
    existing: data.forms.find((f) => f.kind === "expenses"),
    draft: () => draftExpenseForm(conference, data.events, rates, localStorage.getItem(NAME_KEY) ?? "", request),
  });
  const [rateNote, setRateNote] = useState("");
  const totals = formTotals(form, data.expenses);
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
    <label>{label}<input type="number" inputMode="decimal" min="0" step={step} dir="ltr" value={form[key]} onChange={(e) => change({ [key]: e.target.value })} /></label>
  );

  return (
    <form className="request" onSubmit={(e) => { e.preventDefault(); void save().then((ok) => { if (ok) location.hash = `#/${conference.id}/expense-document`; }); }}>
      <section>
        <a href={`#/${conference.id}/expenses`}>חזרה להוצאות</a>
        <h2>{institution.expenseForm.title}</h2>
        <p className="hint">{institution.expenseForm.hint}</p>
        <p className="hint">ההוצאות והקבלות נלקחות מהרשימה. כאן משלימים רק את מה שחסר.</p>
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

      <section>
        <h3>אש״ל</h3>
        <div className="pair">{number("ימי אש״ל", "days", "0.5")}{number("דולר ליום", "dayRate")}</div>
        <p className="hint">{suggested !== null && `לפי הטבלה: עד ${suggested}$ ליום. `}כולל ימי המראה ונחיתה בהתאם לשעות.</p>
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
      </section>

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
  const back = <a href={`#/${conference.id}/expense-form`}>חזרה לעריכה</a>;
  if (!institution || !form) return <main className="page">{back}<p className="empty">עוד אין טופס שמור.</p></main>;
  const { expenseForm: texts } = institution;
  const t = formTotals(form, data.expenses);
  const usdRate = form.usdRate || "";
  const requisition = Number(form.requisitionTotal);

  const line = (key: keyof typeof t.lines) => {
    const amounts: (Amount | null)[] = t.lines[key].length ? t.lines[key] : [null];
    return amounts.map((a, i) => (
      <tr key={`${key}${i}`}>
        <td>{i === 0 && texts.lines[key]}{a && <small>{a.items.map((n) => `${n}. ${data.expenses[n - 1]!.description || "ללא פירוט"}`).join("; ")}</small>}</td>
        <td className="nowrap">{a && a.currency !== "ILS" && money(a.amount, a.currency)}</td>
        <td>{a?.rate}</td>
        <td className="nowrap">{a && money(a.shekels)}</td>
      </tr>
    ));
  };
  const usdLine = (label: string, days: string, rate: string, usd: number, shekels: number) => (
    <tr><td>{label}{usd > 0 && <small>{days} ימים × {rate}$</small>}</td><td className="nowrap">{usd > 0 && `${sum(usd)}$`}</td><td>{usd > 0 && usdRate}</td><td className="nowrap">{shekels > 0 && money(shekels)}</td></tr>
  );

  return (
    <main className="page form-doc">
      <div className="no-print report-tools">{back}<div className="actions"><button className="primary" onClick={() => print()}>שמירה כ־PDF או הדפסה</button></div>
        <p className="hint">לחכות שכל תמונות הקבלות ייטענו למטה לפני השמירה.</p></div>
      <header><img src={institution.logo} alt={institution.name} /><p>{institution.name}<br /><small>{texts.reference}</small></p></header>
      <h1>{texts.title}</h1>
      <p>שם הנוסע: <Fill>{form.name}</Fill> ת״ז: <Fill>{form.idNumber}</Fill> תקציב לחיוב: <Fill>{form.budgetItem}</Fill></p>
      <p>מספר דרישה במערכת: <Fill>{form.requisition}</Fill> סה״כ הדרישה במערכת: <Fill>{requisition ? money(requisition) : ""}</Fill></p>
      <p>תאריך יציאה: <Fill>{numeric(form.from)}</Fill> תאריך חזרה: <Fill>{numeric(form.to)}</Fill> סה״כ ימים: <Fill>{form.to >= form.from ? daysBetween(form.from, form.to) + 1 : ""}</Fill></p>
      <p>יעד ומטרת הנסיעה: <Fill>{form.purpose}</Fill></p>
      <table>
        <thead><tr><th>סעיף</th><th>עלות במט״ח</th><th>שער</th><th>עלות בש״ח</th></tr></thead>
        <tbody>
          {line("flight")}{line("domesticFlight")}{line("fees")}{line("lodging")}
          {usdLine(texts.lines.lodgingNoReceipts, form.noReceiptNights, form.noReceiptRate, t.noReceiptUsd, t.noReceipt)}
          {usdLine(texts.lines.allowance, form.days, form.dayRate, t.allowanceUsd, t.allowance)}
          {line("car")}{line("carInsurance")}{line("fuel")}{line("conference")}{line("phone")}{line("local")}{line("other")}
          <tr className="total"><td colSpan={3}>סה״כ</td><td className="nowrap">{money(t.total)}</td></tr>
          <tr><td colSpan={3}>סה״כ שוריין במערכת, דרישה</td><td className="nowrap">{requisition ? money(requisition) : ""}</td></tr>
          <tr><td colSpan={3}>יתרת ניצול התקציב לאחר רישום הדו״ח</td><td className="nowrap">{requisition ? money(requisition - t.total) : ""}</td></tr>
          <tr><td>התקבל לפני הנסיעה</td><td>{Number(form.advance) ? `${sum(Number(form.advance))}$` : ""}</td><td>{Number(form.advance) ? usdRate : ""}</td><td className="nowrap">{t.advance ? money(t.advance) : ""}</td></tr>
          <tr className="total"><td colSpan={3}>יתרה {t.balance < 0 ? "לשלם למוסד" : "לקבל"}</td><td className="nowrap">{money(Math.abs(t.balance))}</td></tr>
        </tbody>
      </table>
      {(t.missingRate > 0 || t.needsUsdRate) && <p className="late">הטופס חסר: יש סכומים בלי שער המרה.</p>}
      <p className="hint">היתרה כוללת הוצאות ששולמו על ידי הנוסע ואש״ל, פחות המקדמה. הוצאות שהמוסד שילם ישירות נכללות רק בסה״כ.</p>
      <div className="sign-row"><span>חתימה: {form.signature ? <img src={form.signature} alt="חתימה" /> : <Fill />}</span><span>תאריך: <Fill>{form.signedOn && numeric(form.signedOn)}</Fill></span><span>{texts.approval}: <Fill /></span></div>
      <div className="attachment">
        <h2>פירוט ההוצאות</h2>
        <ExpenseTable expenses={data.expenses} />
        <Receipts store={store} expenses={data.expenses} files={data.files} />
      </div>
    </main>
  );
}
