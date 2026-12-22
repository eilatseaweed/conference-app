import { isWritten } from "./tripReport";
import type { ExpenseForm } from "./expenseForm";
import type { Conference, SavedForm, StoredFile } from "./types";

/** The documents the app makes. Saved copies are recognized by these titles at the start of the file name. */
export const DOCUMENTS = { expenses: "דו״ח הוצאות", trip: "דו״ח נסיעה", request: "בקשת נסיעה" };
export const copyName = (title: string, conference: string, day: string) => `${title} ${conference} ${day}.pdf`;
const isCopy = (f: StoredFile) => f.category === "travel" && Object.values(DOCUMENTS).some((title) => f.name.startsWith(`${title} `)) && f.name.endsWith(".pdf");

/** What there is to open for each conference, latest conference first. Conferences without any document are left out. */
export function documentsOf(conferences: Conference[], forms: SavedForm[], files: StoredFile[]) {
  return [...conferences].sort((a, b) => b.start_date.localeCompare(a.start_date)).map((conference) => {
    const own = forms.filter((f) => f.conference_id === conference.id);
    const saved = files.filter((f) => f.conference_id === conference.id);
    const report = own.find((f) => f.kind === "expenses")?.data as ExpenseForm | undefined;
    const trip = report?.tripReport;
    const links: { title: string; tab: string }[] = [];
    if (saved.some((f) => f.id === trip?.fileId) || isWritten(trip)) links.push({ title: DOCUMENTS.trip, tab: "trip-document" });
    if (report) links.push({ title: DOCUMENTS.expenses, tab: "expense-document" });
    if (own.some((f) => f.kind === "request")) links.push({ title: DOCUMENTS.request, tab: "request-form" });
    if (own.some((f) => f.kind === "diary")) links.push({ title: "יומן הכנס", tab: "summary-report" });
    return { conference, links, copies: saved.filter(isCopy).sort((a, b) => b.name.localeCompare(a.name)) };
  }).filter((entry) => entry.links.length > 0 || entry.copies.length > 0);
}
