import { inShekels } from "./expenses";
import { tripDays } from "./schedule";
import { dayRate, inIsrael, requisitionsIn, type Rates, type TravelRequest } from "./request";
import type { TripReport } from "./tripReport";
import type { ConfEvent, Conference, Expense, ExpenseCategory } from "./types";

/** What the institute's expense form needs beyond the expenses themselves. */
/** One approved request in the institute's system. A trip can have several, for example one for the car. */
export type Requisition = { number: string; note: string; total: string };
export type Scope = "abroad" | "israel";
export type ExpenseForm = {
  /** Missing in forms saved before the choice existed; read it with scopeOf. */
  scope?: Scope;
  name: string;
  idNumber: string;
  budgetItem: string;
  requisition: string;
  requisitionTotal: string;
  /** What the first requisition covers; asked only when there are more. */
  requisitionNote?: string;
  moreRequisitions?: Requisition[];
  tripReport?: TripReport;
  from: string;
  to: string;
  purpose: string;
  days: string;
  dayRate: string;
  noReceiptNights: string;
  noReceiptRate: string;
  usdRate: string;
  /** In dollars, for a trip abroad. */
  advance: string;
  /** In shekels, for a trip in Israel. */
  advanceIls?: string;
  signature: string;
  signedOn: string;
};

export type LineKey = "flight" | "domesticFlight" | "fees" | "lodging" | "car" | "carInsurance" | "fuel" | "conference" | "phone" | "local" | "food" | "other";
const LINE_OF: Record<ExpenseCategory, LineKey> = {
  flight: "flight", domestic_flight: "domesticFlight", visa: "fees", insurance: "fees", lodging: "lodging",
  car: "car", car_insurance: "carInsurance", fuel: "fuel", registration: "conference", communication: "phone",
  transport: "local", other: "other", food: "food",
};
/** Line names for a trip in Israel. The institute's own form and its numbering cover trips abroad only. */
export const ISRAEL_LINES: Record<LineKey, string> = {
  flight: "טיסות", domesticFlight: "טיסות פנים", fees: "ביטוח ואגרות", lodging: "לינה", car: "השכרת רכב", carInsurance: "ביטוח רכב",
  fuel: "דלק וחנייה", conference: "הרשמה לכנס", phone: "תקשורת", local: "מוניות ותחבורה ציבורית", food: "אוכל", other: "אחר",
};
export const scopeOf = (form: ExpenseForm, country: string): Scope => form.scope ?? (inIsrael(country) ? "israel" : "abroad");
export type Amount = { currency: string; amount: number; rate: number | null; shekels: number; items: number[] };

const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;
const num = (text: string) => Number(text) || 0;

/** Expenses per form line, one amount per currency. Item numbers follow the order of the expense list. */
export function formLines(expenses: Expense[], hasAllowance: boolean): Record<LineKey, Amount[]> {
  const lines = Object.fromEntries(Object.values(LINE_OF).map((key) => [key, [] as Amount[]])) as Record<LineKey, Amount[]>;
  expenses.forEach((e, i) => {
    const shekels = inShekels(e);
    // The allowance already covers meals, so meal receipts are not claimed a second time.
    if (shekels === null || (hasAllowance && e.category === "food")) return;
    const line = lines[LINE_OF[e.category]];
    let entry = line.find((a) => a.currency === e.currency);
    if (!entry) line.push((entry = { currency: e.currency, amount: 0, rate: null, shekels: 0, items: [] }));
    entry.amount = round(entry.amount + e.amount);
    entry.shekels = round(entry.shekels + shekels);
    entry.rate = e.currency === "ILS" ? null : round(entry.shekels / entry.amount, 4);
    entry.items.push(i + 1);
  });
  return lines;
}

/** The requisitions that were filled in, and their sum. */
export function requisitionsOf(form: ExpenseForm) {
  const more = form.moreRequisitions ?? [];
  const list = [{ number: form.requisition, note: more.length ? form.requisitionNote ?? "" : "", total: form.requisitionTotal }, ...more]
    .filter((r) => r.number || num(r.total) > 0);
  return { list, total: round(list.reduce((t, r) => t + num(r.total), 0)) };
}

export function formTotals(saved: ExpenseForm, expenses: Expense[], scope: Scope = "abroad") {
  // Values typed before switching to a trip in Israel stay saved, but do not count.
  const form = scope === "israel" ? { ...saved, days: "", noReceiptNights: "", advance: "", usdRate: "" } : saved;
  const rate = num(form.usdRate);
  const allowanceUsd = round(num(form.days) * num(form.dayRate));
  const noReceiptUsd = round(num(form.noReceiptNights) * num(form.noReceiptRate));
  const allowance = round(allowanceUsd * rate);
  const noReceipt = round(noReceiptUsd * rate);
  const hasAllowance = allowanceUsd > 0;
  const lines = formLines(expenses, hasAllowance);
  const spent = Object.values(lines).flat().reduce((t, a) => t + a.shekels, 0);
  const counted = expenses.filter((e) => !(hasAllowance && e.category === "food"));
  const mine = counted.filter((e) => e.paid_by === "me").reduce((t, e) => t + (inShekels(e) ?? 0), 0);
  const total = round(spent + allowance + noReceipt);
  const advance = scope === "israel" ? round(num(form.advanceIls ?? "")) : round(num(form.advance) * rate);
  return {
    lines, allowanceUsd, allowance, noReceiptUsd, noReceipt, total, advance,
    /** Positive: owed to the traveller. What the institute or someone else paid is in the total but not here. */
    balance: round(mine + allowance + noReceipt - advance),
    mealsLeftOut: expenses.length - counted.length,
    missingRate: counted.filter((e) => inShekels(e) === null).length,
    needsUsdRate: !rate && (allowanceUsd > 0 || noReceiptUsd > 0 || num(form.advance) > 0),
  };
}

export function draftExpenseForm(c: Conference, events: ConfEvent[], rates: Rates, name: string, request?: TravelRequest): ExpenseForm {
  const days = tripDays(c, events.filter((e) => e.kind === "travel"));
  const rate = request?.currency === "USD" && request.stays[0]?.dayRate
    ? request.stays[0].dayRate : String(dayRate({ country: c.country, lodging: "receipts" }, rates) ?? "");
  const [first, ...more] = requisitionsIn(request);
  return {
    scope: inIsrael(c.country) ? "israel" : "abroad",
    name: request?.name || name, idNumber: "", budgetItem: request?.budgetItem ?? "", requisition: first?.number ?? "", requisitionTotal: "", requisitionNote: first?.note ?? "",
    moreRequisitions: more.map((q) => ({ ...q, total: "" })),
    from: days[0]!, to: days.at(-1)!,
    purpose: `${[c.city, c.country].filter(Boolean).join(", ")}: ${request?.legs[0]?.purpose || `השתתפות בכנס ${c.name}`}`,
    days: String(days.length), dayRate: rate, noReceiptNights: "", noReceiptRate: "", usdRate: "", advance: "", signature: "", signedOn: "",
  };
}
