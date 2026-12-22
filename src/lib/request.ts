import { daysBetween } from "./dates";
import type { LineKey } from "./expenseForm";
import { tripDays } from "./schedule";
import type { ConfEvent, Conference } from "./types";

/** Loaded by the person from a file, because the code is public and these details are the institute's. */
export type Institution = {
  format: "conf-institution";
  name: string;
  logo: string;
  form: {
    title: string;
    reference: string;
    declarations: string[];
    approvals: { unitHead: string; hr: string; committee: string; balance: string; finance: string; director: string };
  };
  expenseForm: {
    title: string;
    reference: string;
    lines: Record<LineKey | "lodgingNoReceipts" | "allowance", string>;
    approval: string;
    hint: string;
  };
  hints: { submit: string; submitDaysBefore: number; noLodging: string; car: string };
  rates: Rates;
};
export type Rates = {
  year: number;
  perDiem: number;
  perDiemNoLodging: number;
  lodgingFirst: number;
  lodgingLater: number;
  lodgingLong: number;
  car: number;
  upliftPercent: number;
  upliftCountries: string[];
};

export type Leg = { from: string; to: string; place: string; purpose: string };
/** A missing currency, here and below, is the currency of the form. */
export type Flight = { to: string; amount: string; currency?: string };
export type Stay = { country: string; lodging: "receipts" | "none"; days: string; dayRate: string; nights: string; nightRate: string; nightCurrency?: string };
/** The number of an approved order in the institute's system, and what it covers. */
export type RequestRequisition = { number: string; note: string };
/** Numbers stay as typed text, so an empty field and a zero are different. */
export type TravelRequest = {
  name: string;
  currency: "USD" | "EUR";
  legs: Leg[];
  fundedBy: "fund" | "project";
  /** Holds the name of the project; its number is part of the budget item. The key stays as it is in saved forms. */
  projectNumber: string;
  flights: Flight[];
  stays: Stay[];
  car: string;
  transport: string;
  other: string;
  otherDetails: string;
  carCurrency?: string;
  transportCurrency?: string;
  otherCurrency?: string;
  /** What one unit of each other currency is worth in the currency of the form. */
  rates?: Record<string, string>;
  requisitions?: RequestRequisition[];
  notes?: string;
  budgetItem: string;
  signature: string;
  signedOn: string;
};

export function parseInstitution(text: string): Institution {
  const wrong = new Error("זה לא קובץ הגדרות מוסד תקין.");
  let value: Institution;
  try {
    value = JSON.parse(text) as Institution;
  } catch {
    throw wrong;
  }
  const rates = value?.rates;
  const numbers = [rates?.year, rates?.perDiem, rates?.perDiemNoLodging, rates?.lodgingFirst, rates?.lodgingLater, rates?.lodgingLong, rates?.car, rates?.upliftPercent];
  const valid = value?.format === "conf-institution" && typeof value.name === "string"
    && /^data:image\/(png|jpeg);base64,/.test(value.logo) && numbers.every((n) => typeof n === "number" && n >= 0)
    && Array.isArray(rates.upliftCountries) && Array.isArray(value.form?.declarations) && !!value.form.approvals && !!value.expenseForm?.lines && !!value.hints;
  if (!valid) throw wrong;
  return value;
}

const plain = (country: string) => country.replace(/["'׳״\-־.]/g, " ").replace(/\s+/g, " ").trim();
const ALIASES: Record<string, string> = {
  "אנגליה": "בריטניה", "סקוטלנד": "בריטניה", "ויילס": "בריטניה", "הממלכה המאוחדת": "בריטניה",
  "דרום קוריאה": "קוריאה", "קוריאה הדרומית": "קוריאה", "טאיוואן": "טיוואן", "טייוואן": "טיוואן",
  "נורבגיה": "נורווגיה", "שווייץ": "שוויץ", "קטאר": "קאטר", "שוודיה": "שבדיה",
};
export const sameCountry = (country: string) => ALIASES[plain(country)] ?? plain(country);
export const isAbroad = (country: string) => !!plain(country) && plain(country) !== "ישראל";
export const inIsrael = (country: string) => plain(country) === "ישראל";
export const isUplifted = (country: string, rates: Rates) =>
  rates.upliftCountries.some((c) => sameCountry(c) === sameCountry(country));

const round = (n: number) => Math.round(n * 100) / 100;
const factor = (country: string, rates: Rates) => (isUplifted(country, rates) ? 1 + rates.upliftPercent / 100 : 1);

/** Daily allowance in dollars, or null when the table does not apply. */
export function dayRate(stay: Pick<Stay, "country" | "lodging">, rates: Rates): number | null {
  if (!isAbroad(stay.country)) return null;
  return round((stay.lodging === "none" ? rates.perDiemNoLodging : rates.perDiem) * factor(stay.country, rates));
}

/** The most the table recognises for a stay, in dollars. */
export function lodgingCap(country: string, nights: number, rates: Rates): number {
  const base = nights > 90 ? nights * rates.lodgingLong
    : Math.min(nights, 7) * rates.lodgingFirst + Math.max(0, nights - 7) * rates.lodgingLater;
  return round(base * factor(country, rates));
}

const num = (text: string) => Number(text) || 0;
export const stayTotals = (s: Stay) => ({
  allowance: round(num(s.days) * num(s.dayRate)),
  lodging: s.lodging === "none" ? 0 : round(num(s.nights) * num(s.nightRate)),
});

/** An amount in the currency of the form, or null when the rate is missing. */
export function converted(r: Pick<TravelRequest, "currency" | "rates">, amount: number, currency = r.currency as string): number | null {
  if (!amount || currency === r.currency) return amount;
  const rate = num(r.rates?.[currency] ?? "");
  return rate > 0 ? round(amount * rate) : null;
}
/** Every amount on the form with its currency. The daily allowance is always in the currency of the form. */
const amounts = (r: TravelRequest): [amount: number, currency: string][] => [
  ...r.flights.map((f): [number, string] => [num(f.amount), f.currency ?? r.currency]),
  ...r.stays.flatMap((s): [number, string][] => [[stayTotals(s).allowance, r.currency], [stayTotals(s).lodging, s.nightCurrency ?? r.currency]]),
  [num(r.car), r.carCurrency ?? r.currency], [num(r.transport), r.transportCurrency ?? r.currency], [num(r.other), r.otherCurrency ?? r.currency],
];
/** The other currencies that have an amount, and so need a rate. */
export const foreignCurrencies = (r: TravelRequest) =>
  [...new Set(amounts(r).filter(([amount, currency]) => amount > 0 && currency !== r.currency).map(([, currency]) => currency))];
export const missingRates = (r: TravelRequest) => foreignCurrencies(r).filter((c) => converted(r, 1, c) === null);
export const requestTotal = (r: TravelRequest) =>
  round(amounts(r).reduce((t, [amount, currency]) => t + (converted(r, amount, currency) ?? 0), 0));
export const requisitionsIn = (r: TravelRequest | undefined) => (r?.requisitions ?? []).filter((q) => q.number.trim());

export const legDays = (leg: Leg) => (leg.from && leg.to && leg.to >= leg.from ? daysBetween(leg.from, leg.to) + 1 : 0);

export function emptyStay(country: string, days: number, rates: Rates, currency: "USD" | "EUR" = "USD"): Stay {
  const suggested = currency === "USD" ? dayRate({ country, lodging: "receipts" }, rates) : null;
  return { country, lodging: "receipts", days: days ? String(days) : "", dayRate: suggested === null ? "" : String(suggested), nights: days > 1 ? String(days - 1) : "", nightRate: "" };
}

/** A first draft from what the app already knows about the trip. */
export function draftRequest(c: Conference, events: ConfEvent[], rates: Rates, name: string, fundBudget = ""): TravelRequest {
  const days = tripDays(c, events.filter((e) => e.kind === "travel"));
  const presents = events.some((e) => e.kind === "my_talk");
  return {
    name, currency: "USD",
    legs: [{
      from: days[0]!, to: days.at(-1)!, place: [c.venue, c.city, c.country].filter(Boolean).join(", "),
      purpose: `${presents ? "השתתפות והצגה" : "השתתפות"} בכנס ${c.name}`,
    }],
    fundedBy: "fund", projectNumber: "",
    flights: [{ to: [c.city, c.country].filter(Boolean).join(", "), amount: "" }],
    stays: [emptyStay(c.country, days.length, rates)],
    car: "", transport: "", other: "", otherDetails: `הרשמה לכנס ${c.name}`,
    budgetItem: fundBudget, signature: "", signedOn: "",
  };
}
