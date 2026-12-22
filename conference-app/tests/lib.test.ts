import { describe, expect, it } from "vitest";
import { addMonths, dateRange, formatRange, monthGrid, relativeDay } from "../src/lib/dates";
import { eventsOn, safeUrl, tripDays } from "../src/lib/schedule";
import { checklistFor, ISAP_2027 } from "../src/lib/templates";
import { byTopic, contacts } from "../src/lib/captures";
import { inShekels, toCsv, totals } from "../src/lib/expenses";
import { dragBox, FULL } from "../src/lib/crop";
import { draftExpenseForm, formTotals, requisitionsOf, scopeOf } from "../src/lib/expenseForm";
import { dayRate, draftRequest, lodgingCap, parseInstitution, requestTotal, type Rates } from "../src/lib/request";
import { addCaptures, draftTripReport, isWritten } from "../src/lib/tripReport";
import type { Capture, ConfEvent, Conference, Expense } from "../src/lib/types";

const conference: Conference = { id: "c", ...ISAP_2027.conference };
const event = (over: Partial<ConfEvent>): ConfEvent => ({
  id: "e", conference_id: "c", kind: "session", title: "t", date: "2027-11-22", start_time: null,
  end_date: null, end_time: null, location: "", notes: "", important: false, ...over,
});

describe("dates", () => {
  it("covers whole weeks and survives month and year ends", () => {
    const grid = monthGrid("2027-11-21");
    expect(grid.length % 7).toBe(0);
    expect(grid[0]).toBe("2027-10-31");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-01");
    expect(addMonths("2027-01-10", -1)).toBe("2026-12-01");
  });
  it("does not lose a day when clocks change", () => {
    expect(dateRange("2027-03-25", "2027-03-28")).toHaveLength(4);
  });
  it("reads naturally", () => {
    expect(formatRange("2027-11-21", "2027-11-26")).toBe("21 עד 26 בנובמבר 2027");
    expect(relativeDay("2027-03-15", "2026-12-22")).toBe("בעוד 83 ימים");
  });
});

describe("schedule", () => {
  it("widens the trip for flights but not for deadlines", () => {
    const days = tripDays(conference, [
      event({ kind: "travel", date: "2027-11-18", end_date: "2027-11-19" }),
      event({ kind: "deadline", date: "2027-03-15" }),
    ]);
    expect(days[0]).toBe("2027-11-18");
    expect(days.at(-1)).toBe("2027-11-26");
  });
  it("sorts a day and shows an overnight flight on both days", () => {
    const flight = event({ id: "f", date: "2027-11-21", start_time: "23:00", end_date: "2027-11-22" });
    const late = event({ id: "b", start_time: "14:00" });
    const early = event({ id: "a", start_time: "09:00" });
    expect(eventsOn("2027-11-22", [late, early, flight]).map((e) => e.id)).toEqual(["f", "a", "b"]);
  });
  it("accepts only web links", () => {
    expect(safeUrl("isap2027.com")).toBe("https://isap2027.com/");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("")).toBeNull();
  });
});

describe("checklist", () => {
  it("uses the published deadlines", () => {
    const tasks = checklistFor("2027-11-21", "2027-11-26", "2026-12-22", ISAP_2027.dueDates);
    expect(tasks.find((t) => t.title === "הגשת תקציר")?.due_date).toBe("2027-03-15");
  });
  it("matches every published date to a checklist item", () => {
    const titles = checklistFor("2027-11-21", "2027-11-26", "2026-12-22").map((t) => t.title);
    for (const title of Object.keys(ISAP_2027.dueDates)) expect(titles).toContain(title);
  });
  it("does not open overdue for a conference added late", () => {
    const tasks = checklistFor("2027-01-10", "2027-01-12", "2026-12-22");
    expect(tasks.every((t) => t.due_date! >= "2026-12-22")).toBe(true);
  });
  it("keeps only the follow-up work for a conference that already took place", () => {
    const tasks = checklistFor("2026-12-06", "2026-12-10", "2026-12-22");
    expect(tasks.every((t) => t.category === "after")).toBe(true);
    expect(tasks.find((t) => t.title.includes("דו״ח הוצאות"))?.due_date).toBe("2026-12-24");
  });
});

const expense = (over: Partial<Expense>): Expense => ({
  id: "x", conference_id: "c", date: "2027-11-22", category: "food", description: "", amount: 10,
  currency: "ILS", rate: null, paid_by: "me", receipt_id: null, ...over,
});

describe("expenses", () => {
  it("converts, and never counts an unknown rate as zero silently", () => {
    expect(inShekels(expense({ amount: 12.5, currency: "AUD", rate: 2.4137 }))).toBe(30.17);
    expect(inShekels(expense({ currency: "AUD" }))).toBeNull();
    const sum = totals([
      expense({ amount: 0.1 }), expense({ amount: 0.2 }), expense({ currency: "USD" }),
      expense({ amount: 100, paid_by: "institute", category: "flight", receipt_id: "r" }),
    ]);
    expect(sum).toMatchObject({ all: 100.3, mine: 0.3, institute: 100, missingRate: 1, missingReceipt: 3 });
  });
  it("writes a CSV that Excel reads as text, not formulas", () => {
    const csv = toCsv([expense({ description: '=1+1 "x"' })]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(`"'=1+1 ""x"""`);
  });
});

const capture = (over: Partial<Capture>): Capture => ({
  id: "k", conference_id: "c", kind: "poster", title: "t", date: "2027-11-22", topic: "", people: "",
  affiliation: "", email: "", link: "", notes: "", important: false, ...over,
});

describe("captures", () => {
  it("groups by topic regardless of case, unsorted last", () => {
    const groups = byTopic([capture({}), capture({}), capture({ topic: "Seaweed" }), capture({ topic: "seaweed " })]);
    expect(groups.map((g) => [g.topic, g.items.length])).toEqual([["Seaweed", 2], ["ללא נושא", 2]]);
  });
  it("lists each contact once", () => {
    const people = contacts([capture({ people: "A", email: "a@x.org" }), capture({ email: "A@x.org", affiliation: "Lab" }), capture({})]);
    expect(people).toEqual([{ people: "A", affiliation: "Lab", email: "a@x.org", link: "" }]);
  });
});

// Made-up rates: the institute's real ones are private and never belong in this repository.
const rates: Rates = {
  year: 2030, perDiem: 100, perDiemNoLodging: 160, lodgingFirst: 300, lodgingLater: 200, lodgingLong: 150,
  car: 50, upliftPercent: 25, upliftCountries: ["אוסטרליה", "הונג-קונג", "בריטניה"],
};

describe("travel request", () => {
  it("suggests an allowance by country, and none inside Israel", () => {
    expect(dayRate({ country: "אוסטרליה", lodging: "receipts" }, rates)).toBe(125);
    expect(dayRate({ country: "אוסטרליה", lodging: "none" }, rates)).toBe(200);
    expect(dayRate({ country: "פורטוגל", lodging: "receipts" }, rates)).toBe(100);
    expect(dayRate({ country: "הונג קונג", lodging: "receipts" }, rates)).toBe(125);
    expect(dayRate({ country: "אנגליה ", lodging: "receipts" }, rates)).toBe(125);
    expect(dayRate({ country: "ישראל", lodging: "receipts" }, rates)).toBeNull();
    expect(dayRate({ country: "", lodging: "receipts" }, rates)).toBeNull();
  });
  it("limits lodging by the number of nights", () => {
    expect(lodgingCap("פורטוגל", 5, rates)).toBe(1500);
    expect(lodgingCap("פורטוגל", 9, rates)).toBe(2500);
    expect(lodgingCap("אוסטרליה", 100, rates)).toBe(18750);
  });
  it("starts from the trip's flights and adds everything up", () => {
    const trip = [event({ kind: "travel", date: "2027-11-19" }), event({ kind: "travel", date: "2027-11-28" }), event({ kind: "deadline", date: "2027-11-01" })];
    const r = draftRequest(conference, trip, rates, "א");
    expect(r.legs[0]).toMatchObject({ from: "2027-11-19", to: "2027-11-28" });
    expect(r.stays[0]).toMatchObject({ days: "10", nights: "9", dayRate: "125" });
    r.flights[0]!.amount = "1500.10"; r.stays[0]!.nightRate = "100"; r.other = "0.20";
    expect(requestTotal(r)).toBe(3650.3);
    r.stays[0]!.lodging = "none";
    expect(requestTotal(r)).toBe(2750.3);
  });
  it("refuses a file that is not an institution file", () => {
    expect(() => parseInstitution("{}")).toThrow();
    expect(() => parseInstitution("no")).toThrow();
  });
});

describe("institute expense form", () => {
  const form = { ...draftExpenseForm(conference, [], rates, "א"), days: "4", dayRate: "125", usdRate: "3", advance: "200" };
  it("pays the allowance instead of meals, and leaves the institute's payments out of the balance", () => {
    const t = formTotals(form, [
      expense({ amount: 3000, category: "flight", paid_by: "institute" }),
      expense({ amount: 50, category: "food" }),
      expense({ amount: 100, category: "lodging", currency: "AUD", rate: 2 }),
      expense({ amount: 50, category: "lodging", currency: "AUD", rate: 2.3 }),
      expense({ amount: 10, category: "visa", currency: "EUR" }),
    ]);
    expect(t.lines.lodging).toEqual([{ currency: "AUD", amount: 150, rate: 2.1, shekels: 315, items: [3, 4] }]);
    expect(t).toMatchObject({ allowance: 1500, total: 4815, advance: 600, balance: 1215, mealsLeftOut: 1, missingRate: 1, needsUsdRate: false });
  });
  it("claims meals by receipt when there is no allowance", () => {
    const t = formTotals({ ...form, days: "", advance: "", usdRate: "" }, [expense({ amount: 50, category: "food" })]);
    expect(t).toMatchObject({ total: 50, balance: 50, mealsLeftOut: 0, needsUsdRate: false });
  });
  it("reports a trip in Israel in shekels, with meals and without the dollar fields", () => {
    const rows = [expense({ amount: 50, category: "food" }), expense({ amount: 300, category: "lodging" })];
    expect(formTotals({ ...form, usdRate: "", advanceIls: "100" }, rows, "israel"))
      .toMatchObject({ total: 350, allowance: 0, advance: 100, balance: 250, mealsLeftOut: 0, needsUsdRate: false });
  });
  it("adds up several requisitions and skips empty ones", () => {
    const first = { ...form, requisition: "100", requisitionTotal: "2000", requisitionNote: "נסיעה" };
    expect(requisitionsOf(first)).toEqual({ list: [{ number: "100", note: "", total: "2000" }], total: 2000 });
    const both = requisitionsOf({ ...first, moreRequisitions: [{ number: "200", note: "רכב", total: "500.5" }, { number: "", note: "", total: "" }] });
    expect(both.total).toBe(2500.5);
    expect(both.list.map((r) => r.note)).toEqual(["נסיעה", "רכב"]);
  });
  it("starts from the country, also for forms saved before the choice existed", () => {
    expect(draftExpenseForm({ ...conference, country: "ישראל" }, [], rates, "א").scope).toBe("israel");
    expect(scopeOf({ ...form, scope: undefined }, "אוסטרליה")).toBe("abroad");
    expect(scopeOf({ ...form, scope: undefined }, "ישראל")).toBe("israel");
    expect(scopeOf({ ...form, scope: "abroad" }, "ישראל")).toBe("abroad");
  });
});

describe("crop box", () => {
  it("stays inside the picture and never collapses", () => {
    expect(dragBox(FULL, "nw", 0.25, 0.5)).toEqual({ x: 0.25, y: 0.5, w: 0.75, h: 0.5 });
    expect(dragBox(FULL, "se", 0.4, 0.4)).toEqual(FULL);
    expect(dragBox({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, "move", 9, -9)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
    expect(dragBox(FULL, "se", -5, -5).w).toBeCloseTo(0.08);
  });
});

describe("trip report", () => {
  it("starts from the schedule and leaves social events and deadlines out", () => {
    const report = draftTripReport(conference, [
      event({ date: "2027-11-22", title: "Opening" }), event({ date: "2027-11-22", title: "Dinner", kind: "social" }),
      event({ date: "2027-11-23", title: "Ulva", kind: "my_talk" }), event({ date: "2027-03-01", title: "Abstract", kind: "deadline" }),
    ]);
    expect(report.dates.split("\n")).toEqual(["21/11/2027 עד 26/11/2027: השתתפות בכנס ISAP 2027", "22/11/2027: Opening", "23/11/2027: הצגה שלי: Ulva"]);
  });
  it("adds captures after what was already written", () => {
    const capture = { id: "1", title: "Kelp", topic: "גידול", people: "Dana", affiliation: "X", email: "d@x.org", notes: "חשוב", link: "" } as Capture;
    const report = addCaptures({ dates: "", activity: "פתיחה", contacts: "", conclusions: "", fileId: null }, [capture]);
    expect(report.activity).toBe("פתיחה\n\nגידול:\n• Kelp, Dana. חשוב");
    expect(report.contacts).toBe("• Dana, X, d@x.org");
    expect(isWritten(report)).toBe(true);
    expect(isWritten({ ...report, activity: " ", contacts: "" })).toBe(false);
  });
});
