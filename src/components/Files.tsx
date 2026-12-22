import { useState } from "react";
import { MAX_FILE_BYTES, type Store, type User } from "../lib/store";
import { FILE_CATEGORIES, type Conference, type FileCategory, type StoredFile } from "../lib/types";
import type { Run } from "../useData";
import { Dialog } from "./Dialog";

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;

type Props = { store: Store; user: User; run: Run; conference: Conference; files: StoredFile[] };

export function Files({ store, user, run, conference, files }: Props) {
  const [adding, setAdding] = useState(false);
  const [tooBig, setTooBig] = useState(false);

  function upload(form: FormData) {
    const file = form.get("file") as File;
    if (file.size > MAX_FILE_BYTES) {
      setTooBig(true);
      return Promise.resolve(false);
    }
    setTooBig(false);
    return run(async () => {
      // Storage keys must be plain ASCII, so the original name lives only in the table.
      const extension = /\.([a-z0-9]{1,8})$/i.exec(file.name)?.[1]?.toLowerCase() ?? "bin";
      const path = `${user.id}/${conference.id}/${crypto.randomUUID()}.${extension}`;
      await store.putBlob(path, file);
      try {
        await store.insert("files", [{
          conference_id: conference.id, category: form.get("category") as FileCategory,
          name: file.name, path, mime: file.type, size: file.size,
        }]);
      } catch (error) {
        await store.removeBlobs([path]).catch(() => {});
        throw error;
      }
    });
  }

  function open(file: StoredFile) {
    // The tab must open during the tap itself, or phones block it as a popup.
    const tab = window.open("", "_blank");
    void run(async () => {
      try {
        const url = await store.blobUrl(file.path);
        if (tab) tab.location.href = url;
        else location.href = url;
      } catch (error) {
        tab?.close();
        throw error;
      }
    });
  }

  function remove(file: StoredFile) {
    if (!confirm(`למחוק את ${file.name}? אי אפשר לשחזר.`)) return;
    void run(async () => {
      await store.removeBlobs([file.path]);
      await store.remove("files", file.id);
    });
  }

  return (
    <section>
      <h2>מה אני מציג</h2>
      {files.length ? (
        <ul className="rows">
          {files.map((f) => (
            <li key={f.id} className="file">
              <button className="row" onClick={() => open(f)}>
                <span><strong><bdi>{f.name}</bdi></strong><small>{FILE_CATEGORIES[f.category]}, <bdi>{formatSize(f.size)}</bdi></small></span>
              </button>
              <button className="quiet" aria-label={`מחיקת ${f.name}`} onClick={() => remove(f)}>מחיקה</button>
            </li>
          ))}
        </ul>
      ) : <p className="empty">כאן נשמרים ההרצאה, הפוסטר והתקציר שלך, כדי שיהיו זמינים מהטלפון.</p>}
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
