import { useState } from "react";
import { MAX_FILE_BYTES, type Store, type User } from "../lib/store";
import { FILE_CATEGORIES, type Conference, type FileCategory, type StoredFile } from "../lib/types";
import { formatSize, openFile, removeFiles, saveFile } from "../lib/files";
import type { Run } from "../useData";
import { Dialog } from "./Dialog";

type Props = { store: Store; user: User; run: Run; conference: Conference; files: StoredFile[] };

export function Files({ store, user, run, conference, files }: Props) {
  const [adding, setAdding] = useState(false);
  const [tooBig, setTooBig] = useState(false);
  const shown = files.filter((f) => f.category in FILE_CATEGORIES);

  function upload(form: FormData) {
    const file = form.get("file") as File;
    if (file.size > MAX_FILE_BYTES) {
      setTooBig(true);
      return Promise.resolve(false);
    }
    setTooBig(false);
    return run(() => saveFile(store, user, file, {
      conference_id: conference.id, category: form.get("category") as FileCategory,
    }));
  }

  function remove(file: StoredFile) {
    if (!confirm(`למחוק את ${file.name}? אי אפשר לשחזר.`)) return;
    void run(() => removeFiles(store, [file]));
  }

  return (
    <section>
      <h2>הקבצים שלי</h2>
      {shown.length ? (
        <ul className="rows">
          {shown.map((f) => (
            <li key={f.id} className="file">
              <button className="row" onClick={() => openFile(store, run, f)}>
                <span><strong><bdi>{f.name}</bdi></strong><small>{FILE_CATEGORIES[f.category as keyof typeof FILE_CATEGORIES]}, <bdi>{formatSize(f.size)}</bdi></small></span>
              </button>
              <button className="quiet" aria-label={`מחיקת ${f.name}`} onClick={() => remove(f)}>מחיקה</button>
            </li>
          ))}
        </ul>
      ) : <p className="empty">כאן נשמרים ההרצאה, הפוסטר, התקציר ומסמכי הנסיעה שלך, כדי שיהיו זמינים מהטלפון.</p>}
      <button className="primary" onClick={() => { setTooBig(false); setAdding(true); }}>העלאת קובץ</button>
      {adding && (
        <Dialog title="העלאת קובץ" submitLabel="העלאה" onClose={() => setAdding(false)} onSubmit={upload}>
          <label>סוג
            <select name="category" defaultValue="talk">
              {Object.entries(FILE_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>קובץ<input name="file" type="file" required /></label>
          {tooBig ? <p className="error" role="alert">הקובץ גדול מ־50MB. אפשר לייצא אותו כ־PDF מוקטן ולנסות שוב.</p>
            : <p className="hint">עד 50MB לקובץ.</p>}
        </Dialog>
      )}
    </section>
  );
}
