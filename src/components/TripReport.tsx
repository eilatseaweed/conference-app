import { useState } from "react";
import { draftExpenseForm, type ExpenseForm } from "../lib/expenseForm";
import { openFile, removeFiles, saveFile, takeFiles } from "../lib/files";
import type { Institution, TravelRequest } from "../lib/request";
import type { Store, User } from "../lib/store";
import { addCaptures, addText, draftTripReport, isWritten, type TripReport } from "../lib/tripReport";
import type { Conference, StoredFile } from "../lib/types";
import { wordText } from "../lib/wordText";
import type { Data, Run } from "../useData";
import { NAME_KEY, PrintButton, useReceipts } from "./Reports";
import { SaveCopy } from "./SaveCopy";
import { PdfMedia } from "./Media";
import { Fill, numeric, usePageTitle } from "./TravelRequest";
import { useSavedForm } from "./useSavedForm";

type Props = { store: Store; user: User; run: Run; conference: Conference; data: Data };
const SECTIONS = [
  ["dates", "פירוט לפי תאריכים"], ["activity", "הפעילות המקצועית"], ["contacts", "מפגשים וקשרים"], ["conclusions", "מסקנות והמשך"],
] as const;

export function TripReportTab(props: Props) {
  const institution = props.data.institutions[0]?.data;
  if (!institution) return (
    <section>
      <h2>דו״ח נסיעה</h2>
      <p className="empty">קודם צריך לטעון את קובץ הגדרות המוסד, פעם אחת, <a href={`#/${props.conference.id}/request`}>בלשונית בקשת נסיעה</a>.</p>
    </section>
  );
  return <Editor {...props} institution={institution} />;
}

function Editor({ store, user, run, conference, data, institution }: Props & { institution: Institution }) {
  const request = data.forms.find((f) => f.kind === "request")?.data as TravelRequest | undefined;
  const { form, latest, change, save, status } = useSavedForm({
    store, run, conferenceId: conference.id, kind: "expenses",
    existing: data.forms.find((f) => f.kind === "expenses"),
    draft: () => draftExpenseForm(conference, data.events, institution.rates, localStorage.getItem(NAME_KEY) ?? "", request),
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [draft] = useState(() => draftTripReport(conference, data.events));
  const report = form.tripReport ?? draft;
  const file = data.files.find((f) => f.id === report.fileId);
  // The signature on the expense report is about the expenses, so writing here does not remove it.
  const edit = (next: TripReport) => change({ tripReport: next }, true);

  async function upload(input: HTMLInputElement) {
    const [chosen] = takeFiles(input);
    if (!chosen) return;
    setMessage("");
    setBusy(true);
    try {
      if (/\.docx$/i.test(chosen.name)) {
        const text = await wordText(chosen);
        edit(addText(latest().tripReport ?? draft, text));
        setMessage("הטקסט מה־Word נוסף ל״הפעילות המקצועית״. תמונות ועיצוב לא עוברים.");
      } else if (chosen.type === "application/pdf" || /\.pdf$/i.test(chosen.name)) {
        let added: StoredFile | undefined;
        if (await run(async () => { added = await saveFile(store, user, chosen, { conference_id: conference.id, category: "travel" }); })) {
          edit({ ...(latest().tripReport ?? draft), fileId: added!.id });
          await save();
        }
      } else {
        setMessage("אפשר לצרף PDF או Word מסוג docx. קובץ אחר צריך לשמור קודם כ־PDF.");
      }
    } catch (error) {
      setMessage((error as Error).message);
    }
    setBusy(false);
  }

  async function detach() {
    if (!file || !confirm("להסיר את הקובץ מהדו״ח ולמחוק אותו?")) return;
    edit({ ...report, fileId: null });
    if (await save()) await run(() => removeFiles(store, [file]));
  }

  async function finish() {
    if (!form.tripReport) edit(report);
    if (await save()) location.hash = `#/${conference.id}/expense-form`;
  }

  return (
    <form className="request" onSubmit={(e) => { e.preventDefault(); void finish(); }}>
      <section>
        <a href={`#/${conference.id}/expenses`}>חזרה להוצאות</a>
        <h2>דו״ח נסיעה</h2>
        <p className="hint">דו״ח קצר על הפעילות המקצועית, עם פירוט תאריכים. הוא מצורף לדו״ח ההוצאות, אחרי דף הסיכום.</p>
        {file ? (
          <>
            <p>מצורף קובץ מוכן: <bdi>{file.name}</bdi></p>
            <div className="actions">
              <button type="button" onClick={() => openFile(store, run, file)}>הצגת הקובץ</button>
              <button type="button" className="quiet" onClick={() => void detach()}>הסרת הקובץ</button>
            </div>
          </>
        ) : (
          <>
            <label className="button file-pick">{busy ? "טוען…" : "יש לי דו״ח מוכן, PDF או Word"}
              <input type="file" disabled={busy} accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => void upload(e.target)} /></label>
            <p className="hint">PDF מצורף כמו שהוא. מ־Word עובר רק הטקסט, ואפשר לערוך אותו כאן.</p>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </section>
      {!file && (
        <>
          <section>
            <h3>פרטי הנסיעה</h3>
            <label>שם הנוסע/ת<input value={form.name} required onChange={(e) => change({ name: e.target.value })} /></label>
            <div className="pair">
              <label>תאריך יציאה<input type="date" value={form.from} required onChange={(e) => change({ from: e.target.value })} /></label>
              <label>תאריך חזרה<input type="date" value={form.to} min={form.from} required onChange={(e) => change({ to: e.target.value })} /></label>
            </div>
            <label>יעד ומטרת הנסיעה<textarea rows={2} dir="auto" value={form.purpose} required onChange={(e) => change({ purpose: e.target.value })} /></label>
            <p className="hint">הפרטים משותפים עם דו״ח ההוצאות. שם הכנס, המקום והתאריכים שלו נלקחים מהכנס.</p>
          </section>
          <section>
            <h3>תוכן הדו״ח</h3>
            {data.captures.length > 0 && (
              <>
                <button type="button" onClick={() => edit(addCaptures(report, data.captures))}>הוספה מהתיעוד ({data.captures.length})</button>
                <p className="hint">ההרצאות, הפוסטרים וההערות שתיעדת נוספים כטקסט, ואפשר לערוך ולקצר.</p>
              </>
            )}
            {SECTIONS.map(([key, label]) => (
              <label key={key}>{label}<textarea rows={key === "activity" ? 10 : 5} dir="auto" value={report[key]} onChange={(e) => edit({ ...report, [key]: e.target.value })} /></label>
            ))}
            <p className="hint">חלק שנשאר ריק לא יופיע בדו״ח.</p>
          </section>
        </>
      )}
      <div className="actions save-bar"><button className="primary">שמירה וצירוף לדו״ח ההוצאות</button><span className="hint" role="status">{status}</span></div>
    </form>
  );
}

/** The trip report on its own, without the expenses. */
export function TripReportDocument({ store, user, run, conference, data }: Props) {
  const institution = data.institutions[0]?.data;
  const form = data.forms.find((f) => f.kind === "expenses")?.data as ExpenseForm | undefined;
  const file = data.files.find((f) => f.id === form?.tripReport?.fileId);
  usePageTitle(`דוח נסיעה ${conference.name} ${form?.name ?? ""}`.trim());
  const { waiting, onSettled } = useReceipts([], data.files, file);
  const back = <a href={`#/${conference.id}/trip-report`}>חזרה לעריכה</a>;
  if (!institution || !form || !(file || isWritten(form.tripReport))) return <main className="page">{back}<p className="empty">עוד אין דו״ח נסיעה.</p></main>;
  return (
    <main className="page form-doc">
      <div className="no-print report-tools">{back}<div className="actions"><PrintButton waiting={waiting} />
        {!file && <SaveCopy store={store} user={user} run={run} conference={conference} files={data.files} kind="trip" />}</div></div>
      <TripReportPages store={store} institution={institution} conference={conference} form={form} file={file} onSettled={onSettled} />
    </main>
  );
}

/** The report as it is printed: the uploaded PDF as it is, or the written text under the institute's heading. */
export function TripReportPages({ store, institution, conference: c, form, file, onSettled }:
  { store: Store; institution: Institution; conference: Conference; form: ExpenseForm; file?: StoredFile; onSettled: (id: string) => void }) {
  const report = form.tripReport;
  if (file) return (
    <div className="attachment"><h2>דו״ח נסיעה</h2><div className="receipt"><PdfMedia store={store} file={file} alt="דו״ח נסיעה" onSettled={() => onSettled(file.id)} /></div></div>
  );
  if (!isWritten(report)) return null;
  const place = [c.venue, c.city, c.country].filter(Boolean).join(", ");
  return (
    <div className="attachment trip-report">
      <header><img src={institution.logo} alt={institution.name} /><p>{institution.name}</p></header>
      <h1>דו״ח נסיעה</h1>
      <p>שם הנוסע: <Fill>{form.name}</Fill></p>
      <p>תאריך יציאה: <Fill>{numeric(form.from)}</Fill> תאריך חזרה: <Fill>{numeric(form.to)}</Fill></p>
      <p>יעד ומטרת הנסיעה: <Fill>{form.purpose}</Fill></p>
      <p>הכנס: <Fill>{c.name}</Fill> {numeric(c.start_date)} עד {numeric(c.end_date)}</p>
      {place && <p>מקום הכנס: <Fill>{place}</Fill></p>}
      {SECTIONS.map(([key, label]) => report[key].trim() && (
        <section key={key}><h2>{label}</h2>{report[key].trim().split("\n").map((line, i) => <p key={i} dir="auto">{line || "\u00A0"}</p>)}</section>
      ))}
    </div>
  );
}
