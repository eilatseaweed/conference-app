import { addDays, dateRange, daysBetween, formatShort, formatWeekday, today } from "./dates";
import type { ConfEvent, Conference } from "./types";

// Shabbat and the holidays, as kept in Israel. Everything is computed here, so it works for any year without a network.

/** Days from the Hebrew calendar's epoch to 1 Tishrei: the mean new moon of the year, with the traditional postponements. */
function newYear(year: number): number {
  const months = Math.floor((235 * year - 234) / 19);
  const parts = 12084 + 13753 * months;
  const day = 29 * months + Math.floor(parts / 25920);
  return (3 * (day + 1)) % 7 < 3 ? day + 1 : day;
}
function roshHashana(year: number): string {
  const [before, day, after] = [newYear(year - 1), newYear(year), newYear(year + 1)];
  const shift = after - day === 356 ? 2 : day - before === 382 ? 1 : 0;
  // 1 Tishrei 5788 fell on 2 October 2027.
  return addDays("2027-10-02", day + shift - NEW_YEAR_5788);
}
const NEW_YEAR_5788 = newYear(5788);

export type HebrewDay = {
  /** "holy": Shabbat or a holiday. "eve": it begins that evening. "mid": the middle days of Pesach and Sukkot. */
  kind: "holy" | "eve" | "mid";
  name: string;
  /** Fits in a calendar cell. Shabbat needs none: it has its own column. */
  short: string;
};

const years = new Map<number, Map<string, [name: string, short: string]>>();
/** The holidays of a civil year. Passover and Shavuot are counted back from the following Rosh Hashana. */
function holidaysOf(year: number) {
  const known = years.get(year);
  if (known) return known;
  const start = roshHashana(year + 3761);
  const days = new Map<string, [string, string]>();
  const add = (offset: number, name: string, short = name) => days.set(addDays(start, offset), [name, short]);
  add(-163, "פסח");
  add(-157, "שביעי של פסח", "שביעי פסח");
  add(-113, "שבועות");
  add(0, "ראש השנה");
  add(1, "ראש השנה");
  add(9, "יום כיפור");
  add(14, "סוכות");
  add(21, "שמחת תורה");
  for (let i = -162; i <= -158; i++) add(i, "חול המועד פסח", "חוה״מ");
  for (let i = 15; i <= 20; i++) add(i, "חול המועד סוכות", "חוה״מ");
  years.set(year, days);
  return days;
}
const isSaturday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() === 6;

export function hebrewDay(day: string): HebrewDay | null {
  const [name, short] = holidaysOf(Number(day.slice(0, 4))).get(day) ?? ["", ""];
  const mid = short === "חוה״מ";
  if (isSaturday(day)) return { kind: "holy", name: name ? `שבת, ${name}` : "שבת", short };
  if (name && !mid) return { kind: "holy", name, short };
  const tomorrow = addDays(day, 1);
  const [next, nextShort] = holidaysOf(Number(tomorrow.slice(0, 4))).get(tomorrow) ?? ["", ""];
  const holiday = next && nextShort !== "חוה״מ" ? next : "";
  if (holiday || isSaturday(tomorrow)) {
    const eve = `ערב ${[isSaturday(tomorrow) && "שבת", holiday].filter(Boolean).join(" ו")}`;
    return { kind: "eve", name: mid ? `${eve}, ${name}` : eve, short: holiday ? "ערב חג" : short };
  }
  return mid ? { kind: "mid", name, short } : null;
}
const isHoly = (day: string) => hebrewDay(day)?.kind === "holy";
const unique = (items: string[]) => [...new Set(items)];
const dated = (day: string) => `${formatWeekday(day)}, ${formatShort(day)}`;

/** What to know about the dates of a conference before deciding to go and before booking. */
export function conferenceNotices(start: string, end: string): string[] {
  if (!start || !end || end < start || daysBetween(start, end) > 60) return [];
  const notices: string[] = [];
  const days = dateRange(start, end);
  const holidays = days.filter((d) => holidaysOf(Number(d.slice(0, 4))).has(d));
  if (holidays.length) {
    const names = unique(holidays.map((d) => holidaysOf(Number(d.slice(0, 4))).get(d)![0]));
    notices.push(`הכנס נופל על ${names.join(", ")} (${unique([holidays[0]!, holidays.at(-1)!]).map(formatShort).join(" עד ")}).`);
  }
  const saturdays = days.filter((d) => isSaturday(d) && !holidays.includes(d));
  if (saturdays.length) notices.push(`יש שבת בתוך הכנס: ${saturdays.map(formatShort).join(", ")}.`);

  if (isHoly(addDays(start, -1)) && !isHoly(start)) {
    let first = addDays(start, -1);
    while (isHoly(addDays(first, -1))) first = addDays(first, -1);
    notices.push(`הכנס מתחיל מיד אחרי ${span(first, addDays(start, -1))}. כדאי להגיע עוד לפני כניסת ${itself(first)}, ב${dated(addDays(first, -1))}.`);
  }
  // A last day that is itself holy keeps the traveller there just the same.
  const next = isHoly(end) ? end : addDays(end, 1);
  if (isHoly(next)) {
    let last = next;
    while (isHoly(addDays(last, 1))) last = addDays(last, 1);
    notices.push(`הכנס מסתיים ${isHoly(end) ? "ב" : "ממש לפני "}${span(next, last)}. כדאי לתכנן לינה עד צאת ${itself(last)}, ב${dated(last)}.`);
  }
  return notices;
}
/** The names of Shabbat and the holidays among these days, each once. */
const namesOf = (days: string[]) =>
  unique([...(days.some(isSaturday) ? ["שבת"] : []), ...days.map((d) => hebrewDay(d)!.name.replace(/^שבת(, )?/, ""))]).filter(Boolean).join(" ו");
const span = (first: string, last: string) => namesOf(dateRange(first, last));
const itself = (day: string) => (isSaturday(day) ? "השבת" : "החג");

/** A journey that touches Shabbat or a holiday, or that may run into the evening when one begins. */
export function travelNotice(e: Pick<ConfEvent, "date" | "start_time" | "end_date" | "end_time">): string | null {
  if (!e.date) return null;
  const end = e.end_date && e.end_date >= e.date ? e.end_date : e.date;
  if (daysBetween(e.date, end) > 10) return null;
  const days = dateRange(e.date, end);
  const holy = days.filter(isHoly);
  if (holy.length) return `הנסיעה נופלת על ${namesOf(holy)} (${holy.map(formatShort).join(", ")}).`;
  const eve = hebrewDay(end);
  // Early arrivals leave time everywhere; sunset itself depends on the place, so later ones are left to the traveller.
  if (eve?.kind !== "eve" || (e.end_time && e.end_time < "14:00")) return null;
  return `הנסיעה ב${eve.name}. כדאי לוודא שמגיעים לפני כניסת ${itself(addDays(end, 1))}.`;
}

/** Everything worth showing for a conference that has not ended. */
export function tripNotices(conference: Conference, events: ConfEvent[], now = today()): string[] {
  const travel = events.filter((e) => e.kind === "travel" && (e.end_date ?? e.date) >= now)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((e) => { const text = travelNotice(e); return text ? [`${e.title}: ${text}`] : []; });
  return [...(conference.end_date >= now ? conferenceNotices(conference.start_date, conference.end_date) : []), ...travel];
}
