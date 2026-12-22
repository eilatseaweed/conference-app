import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { addDays, formatDate, today } from "../lib/dates";
import { fetchRate } from "../lib/expenses";
import {
  converted, dayRate, draftRequest, emptyStay, foreignCurrencies, isAbroad, isUplifted, legDays, lodgingCap, missingRates, parseInstitution,
  requestTotal, requisitionsIn, stayTotals,
  type Institution, type Rates, type RequestRequisition, type Stay, type TravelRequest,
} from "../lib/request";
import type { Store, User } from "../lib/store";
import type { Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { CurrencySelect } from "./CurrencySelect";
import { Dialog } from "./Dialog";
import { NAME_KEY } from "./Reports";
import { SaveCopy } from "./SaveCopy";
import { useSavedForm } from "./useSavedForm";

type TabProps = { store: Store; run: Run; conference: Conference; data: Data };
const symbol = { USD: "$", EUR: "€" };
export const sum = (amount: number) => amount.toLocaleString("en-US", { maximumFractionDigits: 2 });

type OwnSettings = { user: User; onUser: (user: User) => void };

export function RequestTab({ store, user, onUser, run, conference, data }: TabProps & OwnSettings) {
  const saved = data.institutions[0];
  const [message, setMessage] = useState("");
  const [editingRates, setEditingRates] = useState(false);

  async function load(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    setMessage("");
    try {
      const institution = parseInstitution(await file.text());
      await run(() => saved ? store.update("institutions", saved.id, { data: institution }) : store.insert("institutions", [{ data: institution }]));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "הקובץ לא נטען.");
    }
  }
  const picker = (label: string, primary = false) => (
    <label className={primary ? "button primary file-pick" : "button file-pick"}>{label}
      <input type="file" accept=".json,application/json" onChange={(e) => void load(e.target.files)} /></label>
  );

  if (!saved) return (
    <section>
      <h2>בקשת נסיעה לחו״ל</h2>
      <p className="empty">כדי להתחיל, טוענים פעם אחת את קובץ הגדרות המוסד, עם הלוגו, נוסח הטופס ותעריפי האש״ל. הוא נשמר בחשבון שלך בלבד.</p>
      <div className="actions">{picker("טעינת הגדרות המוסד", true)}</div>
      {message && <p className="error" role="alert">{message}</p>}
    </section>
  );
  return (
    <>
      <RequestForm store={store} user={user} onUser={onUser} run={run} conference={conference} data={data} institution={saved.data} />
      <details>
        <summary>הגדרות המוסד</summary>
        <p className="hint">{saved.data.name}. תעריפים לשנת {saved.data.rates.year}.</p>
        <div className="actions"><button onClick={() => setEditingRates(true)}>עדכון תעריפים</button>{picker("טעינת קובץ חדש")}</div>
        {message && <p className="error" role="alert">{message}</p>}
      </details>
      {editingRates && (
        <RatesForm rates={saved.data.rates} onClose={() => setEditingRates(false)}
          onSave={(rates) => run(() => store.update("institutions", saved.id, { data: { ...saved.data, rates } }))} />
      )}
    </>
  );
}

function RatesForm({ rates, onSave, onClose }: { rates: Rates; onSave: (rates: Rates) => Promise<boolean>; onClose: () => void }) {
  const fields: [Exclude<keyof Rates, "upliftCountries">, string][] = [
    ["year", "שנה"], ["perDiem", "אש״ל ליום, עם לינה ($)"], ["perDiemNoLodging", "אש״ל ליום, בלי לינה ($)"],
    ["lodgingFirst", "לינה, 7 לילות ראשונים ($)"], ["lodgingLater", "לינה, לילות 8 עד 90 ($)"], ["lodgingLong", "לינה, מעל 90 לילות ($)"],
    ["car", "רכב ליום ($)"], ["upliftPercent", "תוספת במדינות יקרות (%)"],
  ];
  return (
    <Dialog title="תעריפי נסיעה" onClose={onClose} onSubmit={(form) => onSave({
      ...(Object.fromEntries(fields.map(([key]) => [key, Number(form.get(key))])) as Omit<Rates, "upliftCountries">),
      upliftCountries: String(form.get("countries")).split(/[,\n]/).map((c) => c.trim()).filter(Boolean),
    })}>
      {fields.map(([key, label]) => (
        <label key={key}>{label}<input name={key} type="number" min="0" step={key === "year" ? "1" : "0.01"} inputMode="decimal" dir="ltr" defaultValue={rates[key]} required /></label>
      ))}
      <label>מדינות יקרות, מופרדות בפסיקים<textarea name="countries" rows={5} defaultValue={rates.upliftCountries.join(", ")} /></label>
    </Dialog>
  );
}

/** The signed PDF is named after the page title on phones and computers. */
export function usePageTitle(title: string) {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => { document.title = before; };
  }, [title]);
}

function RequestForm({ store, user, onUser, run, conference, data, institution }: TabProps & OwnSettings & { institution: Institution }) {
  const ownBudget = user.fundBudget ?? "";
  const { rates, hints } = institution;
  const { form: r, latest, change, save, status } = useSavedForm({
    store, run, conferenceId: conference.id, kind: "request",
    existing: data.forms.find((f) => f.kind === "request"),
    draft: () => draftRequest(conference, data.events, rates, localStorage.getItem(NAME_KEY) ?? "", ownBudget),
  });

  /** The number of the fund comes and goes with the fund, so that it is not charged to a project by mistake. */
  function chooseFunding(fundedBy: TravelRequest["fundedBy"]) {
    const current = latest().budgetItem;
    change({ fundedBy, budgetItem: fundedBy === "fund" ? ownBudget || current : current.trim() === ownBudget ? "" : current });
  }
  async function rememberBudget(number: string) {
    if (await run(() => store.setFundBudget(number))) onUser({ ...user, fundBudget: number });
  }

  function changeItem<K extends "legs" | "flights" | "stays">(key: K, index: number, patch: Partial<TravelRequest[K][number]>) {
    const items = latest()[key].map((item, i) => (i === index ? { ...item, ...patch } : item));
    change({ [key]: items } as Partial<TravelRequest>);
  }
  /** Country or lodging changes bring the matching rate from the table. */
  function changeStay(index: number, patch: Partial<Stay>) {
    const next = { ...latest().stays[index]!, ...patch };
    const rate = r.currency === "USD" ? dayRate(next, rates) : null;
    changeItem("stays", index, { ...patch, dayRate: rate === null ? "" : String(rate) });
  }

  const first = r.legs[0]!;
  const submitBy = first.from && addDays(first.from, -hints.submitDaysBefore);
  const sign = symbol[r.currency];
  const amount = (label: string, value: string, set: (v: string) => void) => (
    <label>{label}<input type="number" inputMode="decimal" min="0" step="0.01" dir="ltr" value={value} onChange={(e) => set(e.target.value)} /></label>
  );
  /** The latest rate is filled in by itself; it can be corrected, and typed when there is no network. */
  async function findRates(currencies: string[], again = false) {
    const into = latest().currency;
    for (const currency of currencies) {
      if (currency === into || (!again && Number(latest().rates?.[currency]) > 0)) continue;
      const rate = await fetchRate(currency, undefined, into).catch(() => null);
      if (rate && latest().currency === into) change({ rates: { ...latest().rates, [currency]: String(rate) } });
    }
  }
  /** An amount with a currency of its own. The converted value shows below it. */
  const priced = (label: string, value: string, set: (v: string) => void, currency: string | undefined, setCurrency: (code: string) => void) => {
    const own = currency ?? r.currency;
    const inForm = converted(r, Number(value) || 0, own);
    return (
      <div>
        <div className="pair">
          {amount(label, value, set)}
          <CurrencySelect title={`מטבע: ${label}`} value={own} onChange={(code) => { setCurrency(code); void findRates([code]); }} />
        </div>
        {own !== r.currency && Number(value) > 0 && <p className="hint">{inForm === null ? `חסר שער ל־${own}` : <>שווה <bdi>{sum(inForm)}{sign}</bdi></>}</p>}
      </div>
    );
  };
  const foreign = foreignCurrencies(r);
  const requisitions = r.requisitions?.length ? r.requisitions : [{ number: "", note: "" }];
  const changeRequisition = (i: number, patch: Partial<RequestRequisition>) =>
    change({ requisitions: requisitions.map((q, at) => (at === i ? { ...q, ...patch } : q)) });
  const second = (key: "legs" | "flights" | "stays", label: string, make: () => TravelRequest[typeof key][number]) =>
    r[key].length < 2
      ? <button type="button" onClick={() => change({ [key]: [...r[key], make()] })}>{label}</button>
      : <button type="button" className="quiet" onClick={() => change({ [key]: r[key].slice(0, 1) })}>הסרת השורה השנייה</button>;

  return (
    <form className="request" onKeyDown={stayOnEnter} onSubmit={(e) => { e.preventDefault(); void save().then((ok) => { if (ok) location.hash = `#/${conference.id}/request-form`; }); }}>
      <section>
        <h2>{institution.form.title}</h2>
        <p className="hint">{hints.submit}{submitBy && ` לנסיעה הזאת: עד ${formatDate(submitBy)}.`}</p>
        <label>שם העובד/ת<input value={r.name} required onChange={(e) => { change({ name: e.target.value }); localStorage.setItem(NAME_KEY, e.target.value); }} /></label>
      </section>

      <section>
        <h3>תאריכים, יעד ומטרה</h3>
        {r.legs.map((leg, i) => (
          <fieldset key={i}>
            <div className="pair">
              <label>מתאריך<input type="date" value={leg.from} required onChange={(e) => changeItem("legs", i, { from: e.target.value })} /></label>
              <label>עד תאריך<input type="date" value={leg.to} min={leg.from} required onChange={(e) => changeItem("legs", i, { to: e.target.value })} /></label>
            </div>
            <p className="hint">סה״כ ימים: {legDays(leg)}</p>
            <label>מוסד או מקום<input dir="auto" value={leg.place} required onChange={(e) => changeItem("legs", i, { place: e.target.value })} /></label>
            <label>מטרת הנסיעה<textarea rows={2} dir="auto" value={leg.purpose} required onChange={(e) => changeItem("legs", i, { purpose: e.target.value })} /></label>
          </fieldset>
        ))}
        {second("legs", "הוספת יעד שני", () => ({ from: first.to, to: first.to, place: "", purpose: "" }))}
      </section>

      <section>
        <h3>מימון</h3>
        <label>על חשבון
          <select value={r.fundedBy} onChange={(e) => chooseFunding(e.target.value as TravelRequest["fundedBy"])}>
            <option value="fund">קרן השתלמות</option><option value="project">פרויקט</option>
          </select>
        </label>
        {r.fundedBy === "project" && <label>מספר פרויקט<input dir="ltr" value={r.projectNumber} required onChange={(e) => change({ projectNumber: e.target.value })} /></label>}
        <label>סעיף תקציבי לחיוב<input dir="auto" value={r.budgetItem} onChange={(e) => change({ budgetItem: e.target.value })} /></label>
        {r.fundedBy === "fund" && <FundBudget typed={r.budgetItem.trim()} saved={ownBudget} onFill={() => change({ budgetItem: ownBudget })} onRemember={rememberBudget} />}
        {requisitions.map((q, i) => (
          <div key={i} className="pair">
            <label>מספר דרישה{i > 0 && ` ${i + 1}`}<input dir="ltr" value={q.number} onChange={(e) => changeRequisition(i, { number: e.target.value })} /></label>
            <label>עבור מה<input dir="auto" placeholder="למשל טיסות או רכב" value={q.note} onChange={(e) => changeRequisition(i, { note: e.target.value })} /></label>
          </div>
        ))}
        <div className="actions">
          <button type="button" onClick={() => change({ requisitions: [...requisitions, { number: "", note: "" }] })}>הוספת מספר דרישה</button>
          {requisitions.length > 1 && <button type="button" className="quiet" onClick={() => change({ requisitions: requisitions.slice(0, -1) })}>הסרת הדרישה האחרונה</button>}
        </div>
        <label>מטבע הסיכום בטופס
          <select value={r.currency} onChange={(e) => {
            // The rates were into the previous currency.
            change({ currency: e.target.value as TravelRequest["currency"], rates: {} });
            void findRates(foreignCurrencies(latest()));
          }}>
            <option value="USD">דולר</option><option value="EUR">אירו</option>
          </select>
        </label>
        {r.currency === "EUR" && <p className="late">טבלת האש״ל היא בדולרים. צריך להזין את התעריפים באירו ידנית.</p>}
        <p className="hint">לכל סעיף אפשר לבחור מטבע משלו, והסכום מומר למטבע הסיכום.</p>
      </section>

      <section>
        <h3>טיסות</h3>
        {r.flights.map((f, i) => (
          <fieldset key={i}>
            <label>יעד<input dir="auto" value={f.to} onChange={(e) => changeItem("flights", i, { to: e.target.value })} /></label>
            {priced("מחיר הטיסה", f.amount, (v) => changeItem("flights", i, { amount: v }), f.currency, (currency) => changeItem("flights", i, { currency }))}
          </fieldset>
        ))}
        {second("flights", "הוספת טיסה", () => ({ to: "", amount: "" }))}
      </section>

      <section>
        <h3>אש״ל ולינה</h3>
        {first.from && Number(first.from.slice(0, 4)) !== rates.year && (
          <p className="late">התעריפים השמורים הם לשנת {rates.year}, והנסיעה ב־{first.from.slice(0, 4)}. כדאי לבדוק אם יש טבלה חדשה.</p>
        )}
        {r.stays.map((s, i) => {
          const totals = stayTotals(s);
          const suggested = r.currency === "USD" ? dayRate(s, rates) : null;
          const lodging = converted(r, totals.lodging, s.nightCurrency);
          const cap = lodgingCap(s.country, Number(s.nights) || 0, rates);
          return (
            <fieldset key={i}>
              <label>מדינה<input value={s.country} required onChange={(e) => changeStay(i, { country: e.target.value })} /></label>
              <label>לינה
                <select value={s.lodging} onChange={(e) => changeStay(i, { lodging: e.target.value as Stay["lodging"] })}>
                  <option value="receipts">לינה עם קבלות</option><option value="none">בלי הוצאות לינה</option>
                </select>
              </label>
              {s.lodging === "none" && <p className="late">{hints.noLodging}</p>}
              <div className="pair">
                <label>ימי אש״ל<input type="number" inputMode="decimal" min="0" step="0.5" dir="ltr" value={s.days} onChange={(e) => changeItem("stays", i, { days: e.target.value })} /></label>
                {amount(`תעריף ליום ${sign}`, s.dayRate, (v) => changeItem("stays", i, { dayRate: v }))}
              </div>
              <p className="hint">
                {suggested !== null ? `לפי הטבלה: עד ${suggested}$ ליום${isUplifted(s.country, rates) ? `, כולל תוספת ${rates.upliftPercent}%` : ""}. `
                  : !isAbroad(s.country) && s.country ? "הטבלה היא לנסיעות לחו״ל בלבד. " : ""}
                סה״כ אש״ל: {sum(totals.allowance)}{sign}
              </p>
              {suggested !== null && Number(s.dayRate) > suggested && <p className="late">התעריף גבוה מהטבלה.</p>}
              {s.lodging === "receipts" && (
                <>
                  <label>לילות<input type="number" inputMode="numeric" min="0" step="1" dir="ltr" value={s.nights} onChange={(e) => changeItem("stays", i, { nights: e.target.value })} /></label>
                  {priced("מחיר ללילה", s.nightRate, (v) => changeItem("stays", i, { nightRate: v }), s.nightCurrency, (nightCurrency) => changeItem("stays", i, { nightCurrency }))}
                  {lodging !== null && <p className="hint">סה״כ לינה: <bdi>{sum(lodging)}{sign}</bdi></p>}
                  {r.currency === "USD" && isAbroad(s.country) && lodging !== null && lodging > cap && <p className="late">הסכום גבוה מהתקרה המשוערת ללינה, {sum(cap)}$.</p>}
                </>
              )}
            </fieldset>
          );
        })}
        {second("stays", "הוספת מדינה", () => emptyStay("", 0, rates, r.currency))}
      </section>

      <section>
        <h3>הוצאות נוספות</h3>
        {priced("השכרת רכב", r.car, (v) => change({ car: v }), r.carCurrency, (carCurrency) => change({ carCurrency }))}
        {Number(r.car) > 0 && <p className="late">{hints.car}</p>}
        {priced("אוטובוס, מוניות ורכבות", r.transport, (v) => change({ transport: v }), r.transportCurrency, (transportCurrency) => change({ transportCurrency }))}
        {priced("הרשמה לכנס ואחרות", r.other, (v) => change({ other: v }), r.otherCurrency, (otherCurrency) => change({ otherCurrency }))}
        <label>פירוט<input dir="auto" value={r.otherDetails} onChange={(e) => change({ otherDetails: e.target.value })} /></label>
        {foreign.length > 0 && (
          <fieldset>
            <legend>שערי המרה</legend>
            {foreign.map((c) => (
              <label key={c}><span>כמה <bdi>{r.currency}</bdi> שווה 1 <bdi>{c}</bdi></span>
                <input type="number" inputMode="decimal" min="0.000001" step="any" dir="ltr" required value={r.rates?.[c] ?? ""} onChange={(e) => change({ rates: { ...latest().rates, [c]: e.target.value } })} /></label>
            ))}
            <button type="button" onClick={() => void findRates(foreign, true)}>עדכון לשער האחרון</button>
            <p className="hint">השער האחרון ממולא לבד, ואפשר לתקן אותו.</p>
          </fieldset>
        )}
        <p className="grand">סה״כ: <bdi>{sum(requestTotal(r))}{sign}</bdi></p>
        {missingRates(r).length > 0 && <p className="late">לא כלול בסה״כ, כי חסר שער: {missingRates(r).join(", ")}</p>}
      </section>

      <section>
        <h3>הערות</h3>
        <label>הערות חופשיות<textarea rows={3} dir="auto" value={r.notes ?? ""} onChange={(e) => change({ notes: e.target.value })} /></label>
        <p className="hint">מה שכתוב כאן מופיע גם בטופס המודפס.</p>
      </section>

      <section>
        <h3>הצהרה וחתימה</h3>
        <details><summary>נוסח ההצהרה</summary><Declarations institution={institution} /></details>
        <Signature value={r.signature} onChange={(signature) => change({ signature, signedOn: signature ? today() : "" })} />
        <p className="hint">אפשר גם להשאיר ריק ולחתום על הדף. כל שינוי בטופס מוחק את החתימה.</p>
      </section>

      <div className="actions save-bar"><button className="primary">תצוגה ושמירה כ־PDF</button><span className="hint" role="status">{status}</span></div>
    </form>
  );
}

/** Each user saves the number of their own fund once, and it is filled in from then on. */
function FundBudget({ typed, saved, onFill, onRemember }: { typed: string; saved: string; onFill: () => void; onRemember: (number: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const remember = (number: string) => { setBusy(true); void onRemember(number).finally(() => setBusy(false)); };
  if (!typed && !saved) return <p className="hint">אפשר להקליד כאן פעם אחת את מספר התקציב של קרן ההשתלמות שלך, ולשמור אותו לפעמים הבאות.</p>;
  return (
    <>
      <p className="hint">{typed === saved ? "זה המספר השמור שלך. הוא ימולא לבד בכל בחירה בקרן השתלמות, ורק החשבון שלך רואה אותו."
        : saved ? <>המספר השמור שלך: <bdi>{saved}</bdi></> : "המספר נשמר בחשבון שלך בלבד. משתמשים אחרים לא רואים אותו."}</p>
      <div className="actions">
        {saved && typed !== saved && <button type="button" onClick={onFill}>מילוי המספר השמור</button>}
        {typed && typed !== saved && <button type="button" disabled={busy} onClick={() => remember(typed)}>{saved ? "החלפת המספר השמור" : "לזכור את המספר"}</button>}
        {typed === saved && <button type="button" className="quiet" disabled={busy} onClick={() => remember("")}>מחיקת המספר השמור</button>}
      </div>
    </>
  );
}

export function Signature({ value, onChange, label = "אני חותם/ת על ההצהרה" }: { value: string; onChange: (dataUrl: string) => void; label?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [drawn, setDrawn] = useState(false);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * 600, ((e.clientY - box.top) / box.height) * 200] as const;
  };
  function start(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const context = e.currentTarget.getContext("2d")!;
    Object.assign(context, { lineWidth: 4, lineCap: "round", lineJoin: "round", strokeStyle: "#14213d" });
    context.beginPath();
    context.moveTo(...at(e));
    drawing.current = true;
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = e.currentTarget.getContext("2d")!;
    context.lineTo(...at(e));
    context.stroke();
    setDrawn(true);
  }
  if (value) return (
    <div className="signature"><img src={value} alt="החתימה שלך" /><button type="button" onClick={() => { setDrawn(false); onChange(""); }}>מחיקת החתימה</button></div>
  );
  return (
    <div className="signature">
      <span>חתימה באצבע או בעכבר</span>
      <canvas ref={canvas} width={600} height={200} aria-label="שטח לחתימה" onPointerDown={start} onPointerMove={move} onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }} />
      <div className="actions">
        <button type="button" disabled={!drawn} onClick={() => onChange(canvas.current!.toDataURL("image/png"))}>{label}</button>
        <button type="button" className="quiet" disabled={!drawn} onClick={() => { canvas.current!.getContext("2d")!.clearRect(0, 0, 600, 200); setDrawn(false); }}>ניקוי</button>
      </div>
    </div>
  );
}

const LETTERS = ["א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י"];
export const numeric = (iso: string) => iso.split("-").reverse().join("/");

/** The security notice date stays an empty line, to be filled by hand as on the original form. */
function Declarations({ institution }: { institution: Institution }) {
  return (
    <ol className="letters">
      {institution.form.declarations.map((text, i) => (
        <li key={i}><span>{LETTERS[i]}.</span><span>{text.replace("{securityDate}", "________________")}</span></li>
      ))}
    </ol>
  );
}

/** On a computer, Enter in a field would otherwise jump to the preview in the middle of filling the form. */
export function stayOnEnter(e: KeyboardEvent<HTMLFormElement>) {
  if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
}

export const Fill = ({ children }: { children?: string | number }) => <span className="fill"><bdi>{children || "\u00A0"}</bdi></span>;

/** The printed form. It keeps the numbering of the original, which its own text refers to. */
export function RequestDocument({ store, user, run, conference, data }: TabProps & { user: User }) {
  const institution = data.institutions[0]?.data;
  const r = data.forms.find((f) => f.kind === "request")?.data as TravelRequest | undefined;
  usePageTitle(`בקשת נסיעה ${conference.name} ${r?.name ?? ""}`.trim());
  const back = <a href={`#/${conference.id}/request`}>חזרה לעריכה</a>;
  if (!institution || !r) return <main className="page">{back}<p className="empty">עוד אין טופס שמור.</p></main>;
  const { form } = institution;
  const { approvals } = form;
  const sign = symbol[r.currency];
  const money = (n: number) => (n ? `${sum(n)}${sign}` : "");
  const value = (text: string) => money(Number(text));
  /** The amount as priced, for a cell or a detail; the last column is always in the currency of the form. */
  const own = (amount: number, currency = r.currency as string) => (currency === r.currency ? money(amount) : amount ? `${sum(amount)} ${currency}` : "");
  const inForm = (amount: number, currency?: string) => {
    const result = converted(r, amount, currency);
    return result === null ? "חסר שער" : money(result);
  };
  const priced = (amount: string, currency?: string) => currency && currency !== r.currency && Number(amount) > 0 && <> (<bdi>{own(Number(amount), currency)}</bdi>)</>;
  const foreign = foreignCurrencies(r).filter((c) => converted(r, 1, c) !== null);
  const requisitions = requisitionsIn(r);

  return (
    <main className="page form-doc request-doc">
      <div className="no-print report-tools">{back}<div className="actions"><button className="primary" onClick={() => print()}>שמירה כ־PDF או הדפסה</button>
        <SaveCopy store={store} user={user} run={run} conference={conference} files={data.files} kind="request" /></div>
        <p className="hint">בחלון שנפתח בוחרים ״שמירה כ־PDF״, ואז שולחים את הקובץ.</p></div>
      <header><img src={institution.logo} alt={institution.name} /><p>{institution.name}<br /><small>{form.reference}</small></p></header>
      <h1>{form.title}</h1>
      <p><b>1. שם העובד:</b> <Fill>{r.name}</Fill></p>
      <h2>2. תאריכים, יעד ומטרת הנסיעה</h2>
      {r.legs.map((leg, i) => (
        <div key={i} className="block">
          <p>{LETTERS[i]}. מתאריך <Fill>{numeric(leg.from)}</Fill> עד תאריך <Fill>{numeric(leg.to)}</Fill> מס׳ ימים <Fill>{legDays(leg)}</Fill></p>
          <p>מוסד/מקום: <Fill>{leg.place}</Fill></p>
          <p>מטרת הנסיעה: <Fill>{leg.purpose}</Fill></p>
        </div>
      ))}
      <h2>3. כיסוי הוצאות ע״ח {r.fundedBy === "fund" ? "קרן השתלמות" : <>פרויקט מס׳ <Fill>{r.projectNumber}</Fill></>}</h2>
      <table>
        <thead><tr><th>סעיף</th><th>פירוט</th><th>ימים</th><th>תעריף</th><th>סה״כ</th></tr></thead>
        <tbody>
          {r.flights.map((f, i) => <tr key={`f${i}`}><td>{i === 0 && "א. כרטיס טיסה"}</td><td>יעד: <bdi>{f.to}</bdi>{priced(f.amount, f.currency)}</td><td /><td /><td>{inForm(Number(f.amount), f.currency)}</td></tr>)}
          {r.stays.flatMap((s, i) => {
            const totals = stayTotals(s);
            return [
              <tr key={`a${i}`}><td>{i === 0 && "ב. הוצאות"}</td><td><bdi>{s.country}</bdi>: קצובת אש״ל{s.lodging === "none" && ", ללא הוצאות לינה"}</td><td>{s.days}</td><td>{value(s.dayRate)}</td><td>{money(totals.allowance)}</td></tr>,
              <tr key={`l${i}`}><td /><td><bdi>{s.country}</bdi>: מלון/לינה</td><td>{s.lodging === "none" ? "" : s.nights}</td><td>{s.lodging === "none" ? "" : <bdi>{own(Number(s.nightRate), s.nightCurrency)}</bdi>}</td><td>{inForm(totals.lodging, s.nightCurrency)}</td></tr>,
            ];
          })}
          <tr><td>ג. השכרת רכב</td><td>באישור מראש{priced(r.car, r.carCurrency)}</td><td /><td /><td>{inForm(Number(r.car), r.carCurrency)}</td></tr>
          <tr><td>ד. נסיעות</td><td>אוטובוס/מוניות/רכבות{priced(r.transport, r.transportCurrency)}</td><td /><td /><td>{inForm(Number(r.transport), r.transportCurrency)}</td></tr>
          <tr><td>ה. הרשמה לכנס/אחרות</td><td><bdi>{Number(r.other) ? r.otherDetails : ""}</bdi>{priced(r.other, r.otherCurrency)}</td><td /><td /><td>{inForm(Number(r.other), r.otherCurrency)}</td></tr>
          <tr className="total"><td colSpan={4}>סה״כ</td><td>{sum(requestTotal(r))}{sign}</td></tr>
        </tbody>
      </table>
      {foreign.length > 0 && <p><small>שערי המרה: {foreign.map((c, i) => <span key={c}>{i > 0 && "; "}<bdi>1 {c} = {r.rates![c]} {r.currency}</bdi></span>)}</small></p>}
      {missingRates(r).length > 0 && <p className="late">סכומים שחסר להם שער, ואינם כלולים בסה״כ: {missingRates(r).join(", ")}</p>}
      <h2>4. הצהרת העובד: הובא לידיעתי כדלקמן</h2>
      <Declarations institution={institution} />
      <div className="sign-row"><span>חתימת מבקש האישור: {r.signature ? <img src={r.signature} alt="חתימה" /> : <Fill />}</span><span>תאריך: <Fill>{r.signedOn && numeric(r.signedOn)}</Fill></span></div>
      <p><b>5. סעיף תקציבי לחיוב:</b> <Fill>{r.budgetItem}</Fill>{requisitions.length > 0 && <> <b>{requisitions.length > 1 ? "מספרי דרישה:" : "מספר דרישה:"}</b> {requisitions.map((q, i) => <span key={i}>{i > 0 && ", "}<Fill>{q.number}</Fill>{q.note.trim() && <> (<bdi>{q.note.trim()}</bdi>)</>}</span>)}</>}</p>
      {r.notes?.trim() && <p className="pre"><b>הערות:</b> <span dir="auto">{r.notes.trim()}</span></p>}
      <div className="approvals">
        <h2>6. אישורים</h2>
        <div className="sign-row"><span>א. {approvals.unitHead.replace(/^מנהל(?=\s)/, "מנהל/ת")}: <Fill /></span><span>תאריך: <Fill /></span></div>
        <div className="sign-row"><span>ב. {approvals.hr}: <Fill /></span></div>
        <p>ג. {approvals.committee}</p>
        {[1, 2].map((n) => <div key={n} className="sign-row"><span>{n}) שם: <Fill /></span><span>תאריך: <Fill /></span><span>חתימה: <Fill /></span></div>)}
        <div className="sign-row"><span>ד. {approvals.balance}: <Fill /> $</span><span>חתימה: <Fill /></span></div>
        <div className="sign-row"><span>{approvals.finance}: <Fill /></span></div>
        <div className="sign-row"><span>{approvals.director}: <Fill /></span></div>
      </div>
    </main>
  );
}
