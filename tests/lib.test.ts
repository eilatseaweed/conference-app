import { describe, expect, it } from "vitest";
import { addMonths, dateRange, formatRange, monthGrid, relativeDay } from "../src/lib/dates";
import { eventsOn, safeUrl, tripDays } from "../src/lib/schedule";
import { checklistFor, ISAP_2027 } from "../src/lib/templates";
import { byTopic, emptyCapture, contacts } from "../src/lib/captures";
import { inShekels, payer, toCsv, totals } from "../src/lib/expenses";
import { copyName, DOCUMENTS, documentsOf } from "../src/lib/documents";
import { conferenceNotices, hebrewDay, travelNotice } from "../src/lib/hebrewDays";
import { diaryDays, emptyDiary, gather } from "../src/lib/diary";
import { backupPaths, safeName } from "../src/lib/backup";
import { zip } from "../src/lib/zip";
import { emptyCard, vCard } from "../src/lib/card";
import { paginate, pdfOfImages } from "../src/lib/pdfFile";
import { dragBox, FULL } from "../src/lib/crop";
import { draftExpenseForm, formTotals, requisitionsOf, scopeOf } from "../src/lib/expenseForm";
import { dayRate, draftRequest, lodgingCap, missingRates, parseInstitution, requestTotal, type Rates } from "../src/lib/request";
import { addCaptures, draftTripReport, isWritten } from "../src/lib/tripReport";
import type { Capture, ConfEvent, Conference, Expense, SavedForm, StoredFile } from "../src/lib/types";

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
  it("adds amounts in their own currencies, and leaves out what has no rate", () => {
    const r = draftRequest(conference, [], rates, "א");
    r.stays[0] = { ...r.stays[0]!, dayRate: "", nights: "2", nightRate: "200", nightCurrency: "AUD" };
    r.flights = [{ to: "", amount: "1000" }, { to: "", amount: "100", currency: "ILS" }];
    r.rates = { AUD: "0.65" };
    expect(requestTotal(r)).toBe(1260);
    expect(missingRates(r)).toEqual(["ILS"]);
    r.rates = { ...r.rates, ILS: "0.3" };
    expect(requestTotal(r)).toBe(1290);
    expect(missingRates(r)).toEqual([]);
  });
  it("carries the requisitions into the expense form", () => {
    const r = { ...draftRequest(conference, [], rates, "א"), requisitions: [{ number: "11", note: "טיסות" }, { number: " ", note: "" }, { number: "22", note: "רכב" }] };
    const { list } = requisitionsOf(draftExpenseForm(conference, [], rates, "א", r));
    expect(list.map((q) => [q.number, q.note])).toEqual([["11", "טיסות"], ["22", "רכב"]]);
  });
  it("refuses a file that is not an institution file", () => {
    expect(() => parseInstitution("{}")).toThrow();
    expect(() => parseInstitution("no")).toThrow();
  });
});

describe("payer", () => {
  it("names the submitter and others, and pays back only the submitter", () => {
    expect(payer(expense({}), "ישראלה")).toBe("ישראלה");
    expect(payer(expense({}), " ")).toBe("מגיש/ת הדו״ח");
    expect(payer(expense({ paid_by: "institute" }), "ישראלה")).toBe("כרטיס אשראי חיא״ל");
    expect(payer(expense({ paid_by: "other", payer_name: "דנה" }), "ישראלה")).toBe("דנה");
    const rows = [expense({ amount: 100, category: "lodging" }), expense({ amount: 70, category: "lodging", paid_by: "other", payer_name: "דנה" })];
    expect(totals(rows)).toMatchObject({ all: 170, mine: 100, other: 70 });
    expect(formTotals({ ...draftExpenseForm(conference, [], rates, ""), days: "" }, rows)).toMatchObject({ total: 170, balance: 100 });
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

describe("saved copy", () => {
  it("never cuts a block, keeps headings with their text, and starts attachments on a new page", () => {
    const pages = paginate([
      { top: 0, bottom: 60 }, { top: 60, bottom: 70, leads: true }, { top: 70, bottom: 120 },
      { top: 125, bottom: 130, starts: true }, { top: 130, bottom: 360 },
    ], 100);
    expect(pages).toEqual([[0, 60], [60, 120], [125, 130], [130, 230], [230, 330], [330, 360]]);
    expect(paginate([], 100)).toEqual([]);
    const headings = Array.from({ length: 6 }, (_, i) => ({ top: i * 40, bottom: i * 40 + 40, leads: true }));
    expect(paginate(headings, 100)).toEqual([[0, 80], [80, 160], [160, 240]]);
  });
  it("writes a cross-reference table that points at the objects", async () => {
    const text = await pdfOfImages([{ jpeg: new Uint8Array([65]), width: 1, height: 1 }]).text();
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, i) => expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(offsets).toHaveLength(5);
  });
});

describe("all documents", () => {
  it("lists each conference's own documents and saved copies, latest first", () => {
    const old = { ...conference, id: "old", start_date: "2025-01-01" };
    const form = (conference_id: string, kind: string, data: object) => ({ id: conference_id + kind, conference_id, kind, data }) as SavedForm;
    const file = (name: string, category = "travel") => ({ id: name, conference_id: "old", name, category }) as StoredFile;
    const copy = copyName(DOCUMENTS.request, "X", "2025-01-01");
    const list = documentsOf([old, conference, { ...conference, id: "none" }],
      [form("c", "expenses", { tripReport: { dates: "x", activity: "", contacts: "", conclusions: "", fileId: null } }), form("old", "request", {})],
      [file(copy), file("passport.pdf"), file(copy, "receipt")]);
    expect(list.map((e) => [e.conference.id, e.links.map((l) => l.tab), e.copies.length])).toEqual([
      ["c", ["trip-document", "expense-document"], 0], ["old", ["request-form"], 1],
    ]);
  });
});

describe("contact card", () => {
  it("holds only what was filled in, and escapes separators", () => {
    const text = vCard({ ...emptyCard("Dana Lee Example"), organization: "Algae; Lab, X", phone: "+972 (0)50-123", website: "example.org" });
    expect(text.split("\r\n")).toEqual([
      "BEGIN:VCARD", "VERSION:3.0", "N:Example;Dana Lee;;;", "FN:Dana Lee Example", "ORG:Algae\\; Lab\\, X", "TEL;TYPE=CELL:+972050123", "URL:https://example.org", "END:VCARD",
    ]);
  });
});

describe("Shabbat and holidays", () => {
  const name = (day: string) => hebrewDay(day)?.name ?? null;
  it("matches the published 2027 dates, as kept in Israel", () => {
    expect(["2027-04-21", "2027-04-22", "2027-04-23", "2027-04-28", "2027-04-29", "2027-06-11", "2027-10-01", "2027-10-02", "2027-10-03", "2027-10-11", "2027-10-16", "2027-10-23", "2027-10-24"].map(name)).toEqual([
      "ערב פסח", "פסח", "ערב שבת, חול המועד פסח", "שביעי של פסח", null, "שבועות", "ערב שבת וראש השנה", "שבת, ראש השנה", "ראש השנה", "יום כיפור", "שבת, סוכות", "שבת, שמחת תורה", null,
    ]);
  });
  it("points at the Shabbat around a conference that runs Sunday to Friday", () => {
    const notices = conferenceNotices("2027-11-21", "2027-11-26");
    expect(notices).toHaveLength(2);
    expect(notices[0]).toContain("מתחיל מיד אחרי שבת");
    expect(notices[0]).toContain("19 בנוב׳");
    expect(notices[1]).toContain("ממש לפני שבת");
    expect(notices[1]).toContain("27 בנוב׳");
    expect(conferenceNotices("2027-07-05", "2027-07-08")).toEqual([]);
    expect(conferenceNotices("2027-10-10", "2027-10-13")[0]).toContain("יום כיפור");
  });
  it("warns about journeys on Shabbat and late on its eve", () => {
    const flight = (date: string, end_date: string | null, end_time: string | null) => travelNotice({ date, start_time: null, end_date, end_time });
    expect(flight("2027-11-26", "2027-11-27", "06:00")).toContain("נופלת על שבת");
    expect(flight("2027-11-19", null, "17:00")).toContain("לפני כניסת השבת");
    expect(flight("2027-11-19", null, "09:00")).toBeNull();
    expect(flight("2027-11-18", null, null)).toBeNull();
  });
});

describe("conference diary", () => {
  const conference = { id: "c", name: "C", start_date: "2027-11-21", end_date: "2027-11-26", city: "", country: "", venue: "", website: "", notes: "" };
  const talk = (id: string, more = {}) => ({ ...emptyCapture(conference), id, title: id, date: "2027-11-22", ...more });
  it("lists the days so far, with talks in schedule order", () => {
    const event = { id: "e", conference_id: "c", kind: "session" as const, title: "", date: "2027-11-22", start_time: "09:00:00", end_date: null, end_time: null, location: "", notes: "", important: false };
    const days = diaryDays(conference, [talk("walk-in"), talk("planned", { event_id: "e" })], [event], emptyDiary(), "2027-11-23");
    expect(days.map((d) => d.day)).toEqual(["2027-11-21", "2027-11-22", "2027-11-23"]);
    expect(days[1]!.items.map((c) => c.id)).toEqual(["planned", "walk-in"]);
    expect(diaryDays(conference, [], [], emptyDiary(), "2027-01-01")).toEqual([]);
  });
  it("gathers starred work and ideas once, and keeps what was written", () => {
    const captures = [talk("A", { important: true, people: "Dana" }), talk("B", { ideas: "try it" })];
    const once = gather({ ...emptyDiary(), studies: "mine" }, captures);
    expect(once.studies).toBe("mine\n• A, Dana");
    expect(once.next).toBe("• try it (B)");
    expect(gather(once, captures)).toEqual(once);
  });
});

describe("backup", () => {
  it("gives every file its own valid path", () => {
    const conference = (id: string) => ({ id, name: "Algae: 2027?", start_date: "2027-11-21" }) as Conference;
    const file = (id: string, conference_id: string, name: string, category = "receipt") => ({ id, conference_id, name, category }) as StoredFile;
    const paths = backupPaths([conference("a"), conference("b")], [file("1", "a", "image.jpg"), file("2", "a", "Image.jpg"), file("3", "b", "image.jpg"), file("4", "a", "הרצאה.pdf", "talk")]);
    expect([...paths.values()]).toEqual([
      "2027-11-21 Algae_ 2027_/קבלות/image.jpg", "2027-11-21 Algae_ 2027_/קבלות/Image (2).jpg", "2027-11-21 Algae_ 2027_ (2)/קבלות/image.jpg", "2027-11-21 Algae_ 2027_/קבצים/הרצאה.pdf",
    ]);
    expect(safeName("..")).toBe("ללא שם");
  });
  it("writes an archive with a known checksum", async () => {
    const bytes = new DataView(await (await zip([{ name: "a.txt", content: new Blob(["123456789"]) }])).arrayBuffer());
    expect(bytes.getUint32(0, true)).toBe(0x04034b50);
    expect(bytes.getUint32(14, true)).toBe(0xcbf43926);
    expect(bytes.getUint32(18, true)).toBe(9);
  });
});
