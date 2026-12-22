// Calendar dates are plain "YYYY-MM-DD" strings. Arithmetic runs in UTC so that
// daylight saving changes and the phone's time zone never shift a day.
const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("he-IL", { ...options, timeZone: "UTC" }).format(toMs(iso));

export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
export const addDays = (iso: string, days: number) => fromMs(toMs(iso) + days * DAY);
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY);

export function dateRange(start: string, end: string): string[] {
  const days: string[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Whole weeks, Sunday to Saturday, that cover the month of the given date. */
export function monthGrid(iso: string): string[] {
  const first = `${iso.slice(0, 7)}-01`;
  const last = addDays(addMonths(first, 1), -1);
  const weekday = (d: string) => new Date(toMs(d)).getUTCDay();
  return dateRange(addDays(first, -weekday(first)), addDays(last, 6 - weekday(last)));
}
export function addMonths(iso: string, months: number): string {
  const date = new Date(toMs(`${iso.slice(0, 7)}-01`));
  date.setUTCMonth(date.getUTCMonth() + months);
  return fromMs(date.getTime());
}

export const formatDate = (iso: string) => format(iso, { day: "numeric", month: "long", year: "numeric" });
export const formatShort = (iso: string) => format(iso, { day: "numeric", month: "short" });
export const formatWeekday = (iso: string) => format(iso, { weekday: "long" });
export const formatMonth = (iso: string) => format(iso, { month: "long", year: "numeric" });
export function formatRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  if (start.slice(0, 7) === end.slice(0, 7))
    return `${Number(start.slice(8))} עד ${formatDate(end)}`;
  return `${formatDate(start)} עד ${formatDate(end)}`;
}
export const formatTime = (time: string) => time.slice(0, 5);

export function relativeDay(iso: string, from = today()): string {
  const days = daysBetween(from, iso);
  if (days === 0) return "היום";
  if (days === 1) return "מחר";
  if (days === -1) return "אתמול";
  if (days === 2) return "בעוד יומיים";
  if (days === -2) return "לפני יומיים";
  return days > 0 ? `בעוד ${days} ימים` : `לפני ${-days} ימים`;
}
