import { useState } from "react";
import { makeBackup, type Backup } from "../lib/backup";
import { formatDate, today } from "../lib/dates";
import { formatSize } from "../lib/files";
import type { Store, User } from "../lib/store";
import type { Data } from "../useData";

/** `reload` brings the newest data, so that the backup does not rest on what this screen loaded earlier. */
export function BackupSection({ store, user, reload }: { store: Store; user: User; reload: () => Promise<Data> }) {
  const lastKey = `conf:last-backup:${user.id}`;
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<Backup>();
  const [error, setError] = useState("");
  const [last, setLast] = useState(() => localStorage.getItem(lastKey));

  async function start() {
    setError("");
    setResult(undefined);
    if (!navigator.onLine) return setError("אין חיבור לאינטרנט. הגיבוי צריך רשת כדי להוריד את הקבצים.");
    setProgress("אוסף את הנתונים…");
    try {
      const backup = await makeBackup(store, user, await reload(), (done, total) => setProgress(total ? `מוריד קבצים: ${done} מתוך ${total}` : "מכין את הגיבוי…"));
      const url = URL.createObjectURL(backup.archive);
      const link = Object.assign(document.createElement("a"), { href: url, download: `conference-backup-${today()}.zip` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setResult(backup);
      if (!backup.missing.length) {
        localStorage.setItem(lastKey, today());
        setLast(today());
      }
    } catch (e) {
      setError(`הגיבוי לא הושלם. ${e instanceof Error ? e.message : ""}`);
    }
    setProgress("");
  }

  return (
    <section>
      <h2>גיבוי</h2>
      <p className="hint">קובץ אחד עם כל הכנסים, ההוצאות והקבלות, התמונות, ההקלטות, היומן, הטפסים והכרטיס. יש בו פרטים אישיים, ולכן כדאי לשמור אותו במקום פרטי.</p>
      <div className="actions"><button disabled={!!progress} onClick={() => void start()}>{progress ? "מכין גיבוי…" : "הורדת גיבוי"}</button></div>
      <div role="status">
        {progress && <p>{progress}. להשאיר את המסך פתוח.</p>}
        {result && !result.missing.length && <p>הגיבוי מוכן וההורדה התחילה: {formatSize(result.archive.size)}, {result.files === 1 ? "קובץ אחד" : `${result.files} קבצים`}.</p>}
      </div>
      {result && result.missing.length > 0 && (
        <div role="alert" className="late">
          <p>הגיבוי ירד, אבל הוא לא מלא. קבצים שחסרים בו: {result.missing.length}. כדאי לנסות שוב.</p>
          <ul>{result.missing.slice(0, 10).map((name) => <li key={name}><bdi>{name}</bdi></li>)}</ul>
        </div>
      )}
      {error && <p role="alert" className="late">{error}</p>}
      {last && !progress && <p className="hint">הגיבוי המלא האחרון במכשיר הזה: {formatDate(last)}</p>}
    </section>
  );
}
