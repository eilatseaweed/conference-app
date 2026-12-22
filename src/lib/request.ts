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
export type Flight = { to: string; amount: string };
export type Stay = { country: string; lodging: "receipts" | "none"; days: string; dayRate: string; nights: string; nightRate: string };
/** Numbers stay as typed text, so an empty field and a zero are different. */
export type TravelRequest = {
  name: string;
  currency: "USD" | "EUR";
  legs: Leg[];
  fundedBy: "fund" | "project";
  projectNumber: string;
  flights: Flight[];
  stays: Stay[];
  car: string;
  transport: string;
  other: string;
  otherDetails: string;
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
export const requestTotal = (r: TravelRequest) =>
  round(
    r.flights.reduce((t, f) => t + num(f.amount), 0) +
    r.stays.reduce((t, s) => t + stayTotals(s).allowance + stayTotals(s).lodging, 0) +
    num(r.car) + num(r.transport) + num(r.other));

export const legDays = (leg: Leg) => (leg.from && leg.to && leg.to >= leg.from ? daysBetween(leg.from, leg.to) + 1 : 0);

export function emptyStay(country: string, days: number, rates: Rates, currency: "USD" | "EUR" = "USD"): Stay {
  const suggested = currency === "USD" ? dayRate({ country, lodging: "receipts" }, rates) : null;
  return { country, lodging: "receipts", days: days ? String(days) : "", dayRate: suggested === null ? "" : String(suggested), nights: days > 1 ? String(days - 1) : "", nightRate: "" };
}

/** A first draft from what the app already knows about the trip. */
export function draftRequest(c: Conference, events: ConfEvent[], rates: Rates, name: string): TravelRequest {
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
    budgetItem: "", signature: "", signedOn: "",
  };
}
