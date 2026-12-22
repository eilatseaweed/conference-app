import { addDays } from "./dates";
import type { ConfEvent, Conference, Draft, Task, TaskCategory } from "./types";

type TaskTemplate = { category: TaskCategory; title: string; daysBefore: number };

// Suggested lead times, counted back from the first day of the conference.
const BEFORE: TaskTemplate[] = [
  { category: "documents", title: "דרכון: לבדוק תוקף (רצוי חצי שנה מעבר לחזרה)", daysBefore: 180 },
  { category: "documents", title: "אישור נסיעה ותקציב מהמוסד", daysBefore: 150 },
  { category: "documents", title: "ויזה: לבדוק דרישות ולהגיש בקשה", daysBefore: 90 },
  { category: "documents", title: "ביטוח נסיעות", daysBefore: 21 },
  { category: "conference", title: "הגשת תקציר", daysBefore: 240 },
  { category: "conference", title: "הרשמה ותשלום לכנס", daysBefore: 140 },
  { category: "conference", title: "הכנת ההרצאה או הפוסטר", daysBefore: 21 },
  { category: "conference", title: "הדפסת פוסטר", daysBefore: 10 },
  { category: "travel", title: "הזמנת טיסות", daysBefore: 120 },
  { category: "travel", title: "הזמנת מלון", daysBefore: 120 },
  { category: "travel", title: "הגעה משדה התעופה למלון", daysBefore: 14 },
  { category: "packing", title: "חבילת גלישה או eSIM", daysBefore: 5 },
  { category: "packing", title: "מתאם לשקע חשמל", daysBefore: 5 },
  { category: "packing", title: "כרטיס אשראי ומטבע מקומי", daysBefore: 5 },
  { category: "packing", title: "גיבוי המצגת בענן ובהתקן נייד", daysBefore: 3 },
  { category: "packing", title: "צ׳ק־אין לטיסה", daysBefore: 3 },
];

// Counted from the last day of the conference.
const AFTER = [
  { title: "איסוף קבלות והגשת דו״ח הוצאות", daysAfter: 14 },
  { title: "דו״ח מסכם על הכנס", daysAfter: 21 },
  { title: "מעקב אחרי קשרים חדשים מהכנס", daysAfter: 14 },
];

export type Preset = {
  conference: Draft<Conference>;
  events: Draft<Omit<ConfEvent, "conference_id">>[];
  /** Replaces the suggested due date where the conference published a real one. */
  dueDates: Record<string, string>;
};

type NewTask = Draft<Omit<Task, "conference_id">>;

/** The starting checklist. A conference entered after it began gets only what is left to do afterwards. */
export function checklistFor(start: string, end: string, today: string, dueDates: Record<string, string> = {}) {
  const before = start < today ? [] : BEFORE.map((item): Omit<NewTask, "position"> => {
    const suggested = dueDates[item.title] ?? addDays(start, -item.daysBefore);
    // A conference added late should not open with a list that is already overdue.
    const due = suggested < today ? today : suggested;
    return { category: item.category, title: item.title, due_date: due, done: false };
  });
  const after = AFTER.map((item): Omit<NewTask, "position"> => {
    const suggested = addDays(end, item.daysAfter);
    return { category: "after", title: item.title, due_date: suggested < today ? null : suggested, done: false };
  });
  return [...before, ...after].map((task, position): NewTask => ({ ...task, position }));
}

const deadline = (title: string, date: string, notes = "", important = true) => ({
  kind: "deadline" as const, title, date, notes, important,
  start_time: null, end_date: null, end_time: null, location: "",
});

// Source: https://isap2027.com, checked 22 December 2026.
export const ISAP_2027: Preset = {
  conference: {
    name: "ISAP 2027",
    start_date: "2027-11-21",
    end_date: "2027-11-26",
    city: "פרת׳",
    country: "אוסטרליה",
    venue: "Boola Katitjin, Murdoch University",
    website: "https://isap2027.com/",
    notes: "הקונגרס התשיעי של האגודה הבינלאומית לפיקולוגיה יישומית.",
  },
  events: [
    deadline("הגשת תקציר", "2027-03-15", "באנגלית, עד 300 מילים, בלי טבלאות ותמונות, 3 עד 5 מילות מפתח."),
    deadline("תשובות על תקצירים", "2027-05-30", "", false),
    deadline("סוף הרשמה מוקדמת והרשמת מציגים", "2027-06-30", "לפחות מחבר אחד חייב להירשם עד המועד כדי שהתקציר ייכנס לתוכנית."),
  ],
  dueDates: { "הגשת תקציר": "2027-03-15", "הרשמה ותשלום לכנס": "2027-06-30" },
};
