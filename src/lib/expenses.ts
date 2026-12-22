import { EXPENSE_CATEGORIES, PAID_BY, type Expense, type ExpenseCategory } from "./types";

export const CURRENCIES = ["ILS", "USD", "EUR", "AUD", "DKK", "GBP", "CHF", "JPY", "CAD", "NOK", "SEK", "SGD", "THB", "CNY", "KRW", "NZD"];

/** Shekels, rounded to agorot per line so that the lines always add up to the total. */
export function inShekels(e: Pick<Expense, "amount" | "currency" | "rate">): number | null {
  const rate = e.currency === "ILS" ? 1 : e.rate;
  return rate === null ? null : Math.round(e.amount * rate * 100) / 100;
}

export function totals(expenses: Expense[]) {
  const sum = (rows: Expense[]) => Math.round(rows.reduce((t, e) => t + (inShekels(e) ?? 0) * 100, 0)) / 100;
  const categories = (Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[])
    .map((category) => ({ category, total: sum(expenses.filter((e) => e.category === category)) }))
    .filter((c) => c.total > 0);
  return {
    all: sum(expenses),
    mine: sum(expenses.filter((e) => e.paid_by === "me")),
    institute: sum(expenses.filter((e) => e.paid_by === "institute")),
    other: sum(expenses.filter((e) => e.paid_by === "other")),
    categories,
    missingRate: expenses.filter((e) => inShekels(e) === null).length,
    missingReceipt: expenses.filter((e) => !e.receipt_id).length,
  };
}

/** Who paid, by name. "me" is whoever submits the report. */
export const payer = (e: Pick<Expense, "paid_by" | "payer_name">, reporter: string) =>
  (e.paid_by === "me" ? reporter.trim() : e.paid_by === "other" ? e.payer_name?.trim() : "") || PAID_BY[e.paid_by];

export const money = (amount: number, currency = "ILS") =>
  new Intl.NumberFormat("he-IL", { style: "currency", currency, currencyDisplay: currency === "ILS" ? "symbol" : "code" }).format(amount);

/** Reference rate for a day, or the latest one, from a free public service. Only the currencies and the date are sent. */
export async function fetchRate(currency: string, date?: string, into = "ILS"): Promise<number> {
  const response = await fetch(`https://api.frankfurter.dev/v2/rate/${currency}/${into}${date ? `?date=${date}` : ""}`, {
    signal: AbortSignal.timeout(10_000),
  });
  const rate = response.ok ? Number(((await response.json()) as { rate?: unknown }).rate) : NaN;
  if (!(rate > 0)) throw new Error("no rate");
  return rate;
}

/** A CSV that Excel opens correctly in Hebrew. */
export function toCsv(expenses: Expense[], reporter = ""): string {
  const cell = (value: string | number) => {
    // A leading = + - @ would be run as a formula by Excel.
    const text = typeof value === "string" ? value.replace(/^[=+\-@\t\r]/, "'$&") : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = expenses.map((e, i) => [
    i + 1, e.date, EXPENSE_CATEGORIES[e.category], e.description, e.amount, e.currency,
    e.currency === "ILS" ? 1 : (e.rate ?? ""), inShekels(e) ?? "", payer(e, reporter), e.receipt_id ? "יש" : "אין",
  ]);
  const head = ["מספר", "תאריך", "סוג", "פירוט", "סכום", "מטבע", "שער", "סכום בש״ח", "מי שילם", "קבלה"];
  return "\uFEFF" + [head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}
