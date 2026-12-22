import { describe, expect, it } from "vitest";
import { addMonths, dateRange, formatRange, monthGrid, relativeDay } from "../src/lib/dates";
import { eventsOn, safeUrl, tripDays } from "../src/lib/schedule";
import { checklistFor, ISAP_2027 } from "../src/lib/templates";
import { byTopic, contacts } from "../src/lib/captures";
import { inShekels, toCsv, totals } from "../src/lib/expenses";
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
