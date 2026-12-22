import { useEffect, useRef, useState, type PointerEvent } from "react";
import { addDays, formatDate, today } from "../lib/dates";
import { CURRENCIES, fetchRate } from "../lib/expenses";
import {
  dayRate, draftRequest, emptyStay, isAbroad, isUplifted, legDays, lodgingCap, parseInstitution, requestTotal, stayTotals,
  type Institution, type Rates, type Stay, type TravelRequest,
} from "../lib/request";
import type { Store } from "../lib/store";
import type { Conference } from "../lib/types";
import type { Data, Run } from "../useData";
import { Dialog } from "./Dialog";
import { NAME_KEY } from "./Reports";
import { useSavedForm } from "./useSavedForm";

type TabProps = { store: Store; run: Run; conference: Conference; data: Data };
const symbol = { USD: "$", EUR: "€" };
export const sum = (amount: number) => amount.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function RequestTab({ store, run, conference, data }: TabProps) {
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
      <RequestForm store={store} run={run} conference={conference} data={data} institution={saved.data} />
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

function RequestForm({ store, run, conference, data, institution }: TabProps & { institution: Institution }) {
  const { rates, hints } = institution;
  const { form: r, latest, change, save, status } = useSavedForm({
    store, run, conferenceId: conference.id, kind: "request",
    existing: data.forms.find((f) => f.kind === "request"),
    draft: () => draftRequest(conference, data.events, rates, localStorage.getItem(NAME_KEY) ?? ""),
  });

  function changeItem<K extends "legs" | "flights" | "stays">(key: K, index: number, patch: Partial<TravelRequest[K][number]>) {
    const items = latest.current[key].map((item, i) => (i === index ? { ...item, ...patch } : item));
    change({ [key]: items } as Partial<TravelRequest>);
  }
  /** Country or lodging changes bring the matching rate from the table. */
  function changeStay(index: number, patch: Partial<Stay>) {
    const next = { ...latest.current.stays[index]!, ...patch };
    const rate = r.currency === "USD" ? dayRate(next, rates) : null;
    changeItem("stays", index, { ...patch, dayRate: rate === null ? "" : String(rate) });
  }

  const first = r.legs[0]!;
  const submitBy = first.from && addDays(first.from, -hints.submitDaysBefore);
  const sign = symbol[r.currency];
  const amount = (label: string, value: string, set: (v: string) => void) => (
    <label>{label}<input type="number" inputMode="decimal" min="0" step="0.01" dir="ltr" value={value} onChange={(e) => set(e.target.value)} /></label>
  );
  const second = (key: "legs" | "flights" | "stays", label: string, make: () => TravelRequest[typeof key][number]) =>
    r[key].length < 2
      ? <button type="button" onClick={() => change({ [key]: [...r[key], make()] })}>{label}</button>
      : <button type="button" className="quiet" onClick={() => change({ [key]: r[key].slice(0, 1) })}>הסרת השורה השנייה</button>;

  return (
    <form className="request" onSubmit={(e) => { e.preventDefault(); void save().then((ok) => { if (ok) location.hash = `#/${conference.id}/request-form`; }); }}>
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
          <select value={r.fundedBy} onChange={(e) => change({ fundedBy: e.target.value as TravelRequest["fundedBy"] })}>
            <option value="fund">קרן השתלמות</option><option value="project">פרויקט</option>
          </select>
        </label>
        {r.fundedBy === "project" && <label>מספר פרויקט<input dir="ltr" value={r.projectNumber} required onChange={(e) => change({ projectNumber: e.target.value })} /></label>}
        <label>סעיף תקציבי לחיוב<input dir="auto" value={r.budgetItem} onChange={(e) => change({ budgetItem: e.target.value })} /></label>
        <label>מטבע הטופס
          <select value={r.currency} onChange={(e) => change({ currency: e.target.value as TravelRequest["currency"] })}>
            <option value="USD">דולר</option><option value="EUR">אירו</option>
          </select>
        </label>
        {r.currency === "EUR" && <p className="late">טבלת האש״ל היא בדולרים. צריך להזין את התעריפים באירו ידנית.</p>}
        <Converter into={r.currency} />
      </section>

      <section>
        <h3>טיסות</h3>
        {r.flights.map((f, i) => (
          <div key={i} className="pair">
            <label>יעד<input dir="auto" value={f.to} onChange={(e) => changeItem("flights", i, { to: e.target.value })} /></label>
            {amount(`סכום ${sign}`, f.amount, (v) => changeItem("flights", i, { amount: v }))}
          </div>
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
                  <div className="pair">
                    <label>לילות<input type="number" inputMode="numeric" min="0" step="1" dir="ltr" value={s.nights} onChange={(e) => changeItem("stays", i, { nights: e.target.value })} /></label>
                    {amount(`מחיר ללילה ${sign}`, s.nightRate, (v) => changeItem("stays", i, { nightRate: v }))}
                  </div>
                  <p className="hint">סה״כ לינה: {sum(totals.lodging)}{sign}</p>
                  {r.currency === "USD" && isAbroad(s.country) && totals.lodging > cap && <p className="late">הסכום גבוה מהתקרה המשוערת ללינה, {sum(cap)}$.</p>}
                </>
              )}
            </fieldset>
          );
        })}
        {second("stays", "הוספת מדינה", () => emptyStay("", 0, rates, r.currency))}
      </section>

      <section>
        <h3>הוצאות נוספות</h3>
        {amount(`השכרת רכב ${sign}`, r.car, (v) => change({ car: v }))}
        {Number(r.car) > 0 && <p className="late">{hints.car}</p>}
        {amount(`אוטובוס, מוניות ורכבות ${sign}`, r.transport, (v) => change({ transport: v }))}
        {amount(`הרשמה לכנס ואחרות ${sign}`, r.other, (v) => change({ other: v }))}
        <label>פירוט<input dir="auto" value={r.otherDetails} onChange={(e) => change({ otherDetails: e.target.value })} /></label>
        <p className="grand">סה״כ: <bdi>{sum(requestTotal(r))}{sign}</bdi></p>
      </section>

      <section>
        <h3>הצהרה וחתימה</h3>
        <label>תאריך משלוח ההודעה לקב״ט<input type="date" value={r.securityDate} onChange={(e) => change({ securityDate: e.target.value })} /></label>
        <details><summary>נוסח ההצהרה</summary><Declarations institution={institution} request={r} /></details>
        <Signature value={r.signature} onChange={(signature) => change({ signature, signedOn: signature ? today() : "" })} />
        <p className="hint">אפשר גם להשאיר ריק ולחתום על הדף. כל שינוי בטופס מוחק את החתימה.</p>
      </section>

      <div className="actions save-bar"><button className="primary">תצוגה ושמירה כ־PDF</button><span className="hint" role="status">{status}</span></div>
    </form>
  );
}

/** Registration fees and tickets are often priced in another currency than the form. */
function Converter({ into }: { into: "USD" | "EUR" }) {
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("ILS");
  const [result, setResult] = useState("");
  async function convert() {
    setResult("מחשב…");
    try {
      const rate = currency === into ? 1 : await fetchRate(currency, undefined, into);
      setResult(`${amount} ${currency} = ${sum(Number(amount) * rate)} ${into}, לפי השער האחרון`);
    } catch {
      setResult("לא נמצא שער.");
    }
  }
  return (
    <details>
      <summary>מחשבון המרה</summary>
      <div className="pair">
        <label>סכום<input type="number" inputMode="decimal" min="0" dir="ltr" value={amount} onChange={(e) => { setAmount(e.target.value); setResult(""); }} /></label>
        <label>מטבע<select dir="ltr" value={currency} onChange={(e) => { setCurrency(e.target.value); setResult(""); }}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      <button type="button" disabled={!amount} onClick={() => void convert()}>המרה</button>
      {result && <p role="status" dir="auto">{result}</p>}
    </details>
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
      <span>חתימה באצבע</span>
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

function Declarations({ institution, request }: { institution: Institution; request: TravelRequest }) {
  return (
    <ol className="letters">
      {institution.form.declarations.map((text, i) => (
        <li key={i}><span>{LETTERS[i]}.</span><span>{text.replace("{securityDate}", request.securityDate ? numeric(request.securityDate) : "________________")}</span></li>
      ))}
    </ol>
  );
}

export const Fill = ({ children }: { children?: string | number }) => <span className="fill"><bdi>{children || "\u00A0"}</bdi></span>;

/** The printed form. It keeps the numbering of the original, which its own text refers to. */
export function RequestDocument({ conference, data }: { conference: Conference; data: Data }) {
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

  return (
    <main className="page form-doc">
      <div className="no-print report-tools">{back}<div className="actions"><button className="primary" onClick={() => print()}>שמירה כ־PDF או הדפסה</button></div>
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
          {r.flights.map((f, i) => <tr key={`f${i}`}><td>{i === 0 && "א. כרטיס טיסה"}</td><td>יעד: <bdi>{f.to}</bdi></td><td /><td /><td>{value(f.amount)}</td></tr>)}
          {r.stays.flatMap((s, i) => {
            const totals = stayTotals(s);
            return [
              <tr key={`a${i}`}><td>{i === 0 && "ב. הוצאות"}</td><td><bdi>{s.country}</bdi>: קצובת אש״ל{s.lodging === "none" && ", ללא הוצאות לינה"}</td><td>{s.days}</td><td>{value(s.dayRate)}</td><td>{money(totals.allowance)}</td></tr>,
              <tr key={`l${i}`}><td /><td><bdi>{s.country}</bdi>: מלון/לינה</td><td>{s.lodging === "none" ? "" : s.nights}</td><td>{s.lodging === "none" ? "" : value(s.nightRate)}</td><td>{money(totals.lodging)}</td></tr>,
            ];
          })}
          <tr><td>ג. השכרת רכב</td><td>באישור מראש</td><td /><td /><td>{value(r.car)}</td></tr>
          <tr><td>ד. נסיעות</td><td>אוטובוס/מוניות/רכבות</td><td /><td /><td>{value(r.transport)}</td></tr>
          <tr><td>ה. הרשמה לכנס/אחרות</td><td><bdi>{Number(r.other) ? r.otherDetails : ""}</bdi></td><td /><td /><td>{value(r.other)}</td></tr>
          <tr className="total"><td colSpan={4}>סה״כ</td><td>{sum(requestTotal(r))}{sign}</td></tr>
        </tbody>
      </table>
      <h2>4. הצהרת העובד: הובא לידיעתי כדלקמן</h2>
      <Declarations institution={institution} request={r} />
      <div className="sign-row"><span>חתימת מבקש האישור: {r.signature ? <img src={r.signature} alt="חתימה" /> : <Fill />}</span><span>תאריך: <Fill>{r.signedOn && numeric(r.signedOn)}</Fill></span></div>
      <p><b>5. סעיף תקציבי לחיוב:</b> <Fill>{r.budgetItem}</Fill></p>
      <div className="approvals">
        <h2>6. אישורים</h2>
        <div className="sign-row"><span>א. {approvals.unitHead}: <Fill /></span><span>תאריך: <Fill /></span></div>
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
