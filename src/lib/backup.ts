import { formatDate, today } from "./dates";
import { toCsv } from "./expenses";
import type { Store, User } from "./store";
import { CAPTURE_KINDS, type Conference, type FileCategory, type StoredFile } from "./types";
import type { Data } from "../useData";
import type { Diary } from "./diary";
import { zip } from "./zip";

const FOLDERS: Partial<Record<FileCategory, string>> = { receipt: "קבלות", capture: "תיעוד" };
/** A name that Windows, macOS and phones all accept. */
export const safeName = (name: string) =>
  name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().slice(0, 100).replace(/[. ]+$/, "") || "ללא שם";

/** Where each stored file goes in the backup. Files with the same name get a number. */
export function backupPaths(conferences: Conference[], files: StoredFile[]): Map<string, string> {
  const taken = new Set<string>();
  const unique = (path: string, extension = "") => {
    let result = path + extension;
    for (let n = 2; taken.has(result.toLowerCase()); n++) result = `${path} (${n})${extension}`;
    taken.add(result.toLowerCase());
    return result;
  };
  const folders = new Map(conferences.map((c) => [c.id, unique(safeName(`${c.start_date} ${c.name}`))]));
  return new Map(files.map((f) => {
    const extension = /\.[a-z0-9]{1,8}$/i.exec(f.name)?.[0] ?? "";
    const name = safeName(extension ? f.name.slice(0, -extension.length) : f.name);
    return [f.id, unique(`${folders.get(f.conference_id) ?? "אחר"}/${FOLDERS[f.category] ?? "קבצים"}/${name}`, extension)];
  }));
}

/** The documentation and the diary as plain text, readable without the app. */
export function notesText(conference: Conference, data: Data): string {
  const captures = data.captures.filter((c) => c.conference_id === conference.id);
  const diary = data.forms.find((f) => f.conference_id === conference.id && f.kind === "diary")?.data as Diary | undefined;
  const part = (title: string, text = "") => (text.trim() ? [`${title}:\n${text.trim()}`] : []);
  return [
    ...[...captures].sort((a, b) => a.date.localeCompare(b.date)).map((c) => [
      `${formatDate(c.date)}, ${CAPTURE_KINDS[c.kind]}: ${c.title}`,
      [c.people, c.affiliation, c.email, c.link].filter(Boolean).join(", "), c.notes.trim(), ...part("רעיונות שלי", c.ideas),
    ].filter(Boolean).join("\n")),
    ...Object.entries(diary?.days ?? {}).sort().flatMap(([day, text]) => part(`סיכום היום, ${formatDate(day)}`, text)),
    ...part("מידע חדש", diary?.information), ...part("מחקרים מעניינים", diary?.studies), ...part("רעיונות והמשך", diary?.next),
  ].join("\n\n");
}

export type Backup = { archive: Blob; files: number; /** Names of files that could not be downloaded. */ missing: string[] };

async function download(store: Store, file: StoredFile): Promise<Blob> {
  const url = await store.blobUrl(file.path);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    const blob = await response.blob();
    // A cut connection must not pass as a whole file.
    if (file.size && blob.size !== file.size) throw new Error("size");
    return blob;
  } finally {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}

/** Everything the person has in the app, in one archive: all the data, and every stored file under its conference. */
export async function makeBackup(store: Store, user: User, data: Data, onProgress: (done: number, total: number) => void): Promise<Backup> {
  const paths = backupPaths(data.conferences, data.files);
  const contents = new Map<string, Blob>();
  const missing: string[] = [];
  const waiting = [...data.files];
  let done = 0;
  onProgress(0, data.files.length);
  await Promise.all([1, 2, 3].map(async () => {
    for (let file = waiting.shift(); file; file = waiting.shift()) {
      const wanted = file;
      const blob = await download(store, wanted).catch(() => download(store, wanted)).catch(() => null);
      if (blob) contents.set(wanted.id, blob);
      else missing.push(paths.get(wanted.id)!);
      onProgress(++done, data.files.length);
    }
  }));

  const text = (content: string, type = "text/plain") => new Blob([content], { type: `${type};charset=utf-8` });
  const folderOf = backupPaths(data.conferences, data.conferences.map((c) => ({ id: c.id, conference_id: c.id, category: "other", name: "x" }) as StoredFile));
  const readable = data.conferences.flatMap((c) => {
    const folder = folderOf.get(c.id)!.split("/")[0]!;
    const expenses = data.expenses.filter((e) => e.conference_id === c.id);
    const notes = notesText(c, data);
    return [
      ...(expenses.length ? [{ name: `${folder}/הוצאות.csv`, content: text(toCsv(expenses), "text/csv") }] : []),
      ...(notes ? [{ name: `${folder}/תיעוד ויומן.txt`, content: text(`\uFEFF${notes}`) }] : []),
    ];
  });
  const about = [
    `גיבוי של אפליקציית הכנסים, ${formatDate(today())}`,
    "הקבצים מסודרים בתיקייה לכל כנס. הקובץ data.json מכיל את כל הנתונים, כולל הטפסים, הצ׳ק־ליסט והלו״ז.",
    "הגיבוי כולל פרטים אישיים וחתימות. כדאי לשמור אותו במקום פרטי.",
    ...(missing.length ? [`קבצים שלא ירדו וחסרים כאן:\n${missing.join("\n")}`] : []),
  ].join("\n\n");
  const rows = { ...data, files: data.files.map((f) => ({ ...f, backup_path: contents.has(f.id) ? paths.get(f.id) : null })) };
  const archive = await zip([
    { name: "קרא אותי.txt", content: text(`\uFEFF${about}`) },
    { name: "data.json", content: text(JSON.stringify({ format: "conference-app-backup", version: 1, created: new Date().toISOString(), settings: { fundBudget: user.fundBudget, hideHebrewDays: user.hideHebrewDays }, data: rows }, null, 1), "application/json") },
    ...readable,
    ...data.files.flatMap((f) => (contents.has(f.id) ? [{ name: paths.get(f.id)!, content: contents.get(f.id)! }] : [])),
  ]);
  return { archive, files: contents.size, missing };
}
