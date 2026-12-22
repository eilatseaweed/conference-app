import { addDays } from "./dates";
import type { ConfEvent, Conference, Draft, Place, PlaceKind, Task, TaskCategory } from "./types";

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

type NewPlace = Draft<Omit<Place, "conference_id">>;
export type Preset = {
  conference: Draft<Conference>;
  events: Draft<Omit<ConfEvent, "conference_id">>[];
  places: NewPlace[];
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

const place = (kind: PlaceKind, name: string, address = "", link = "", notes = ""): NewPlace =>
  ({ kind, name, address, link, notes });

// Sources: isap2027.com, transperth.wa.gov.au and westernaustralia.com, checked 22 December 2026.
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
  places: [
    place("venue", "Boola Katitjin, אוניברסיטת מרדוק", "Boola Katitjin, Murdoch University, Perth", "https://isap2027.com/destination/", "תחנת הרכבת Murdoch במרחק הליכה, עם רכבות ואוטובוסים למרכז העיר ולפרימנטל."),
    place("transport", "משדה התעופה", "Perth Airport", "https://www.transperth.wa.gov.au/", "כ־20 דקות ברכב למרכז העיר וכ־25 דקות לאוניברסיטה. קו רכבת Airport מגיע לשדה, ואוטובוס 292 החינמי מחבר את טרמינלים 3 ו־4 לתחנת Redcliffe."),
    place("transport", "תחבורה ציבורית בחינם", "", "https://transperth.wa.gov.au/tickets-fares/free-travel", "אוטובוסי CAT במרכז העיר חינם. בימי ראשון כל הנסיעות חינם למשלמים ב־SmartRider או בכרטיס ללא מגע, ועדיין צריך להעביר את הכרטיס."),
    place("lodging", "איפה כדאי לישון", "", "https://isap2027.com/destination/", "הכנס ממליץ על מרכז פרת׳, פרימנטל או אזור מרדוק. מחירים מוזלים למשתתפים יפורסמו באתר."),
    place("sight", "Kings Park", "Kings Park, Perth", "", "פארק גדול עם תצפית על נהר הסוואן ועל העיר."),
    place("sight", "פרימנטל", "Fremantle, Western Australia", "", "עיר נמל עם המוזיאון הימי וכלא פרימנטל, אתר מורשת עולמית."),
    place("sight", "האי רוטנסט", "Rottnest Island", "", "אי בלי מכוניות, במעבורת מהירה. חופים, מפרצים וקוואקות."),
    place("sight", "חוף קוטסלו", "Cottesloe Beach", "", "חוף ידוע לשקיעה מעל האוקיינוס ההודי."),
    place("sight", "Swan Valley", "Swan Valley, Western Australia", "", "אזור יקבים בנסיעה קצרה מהעיר."),
    place("info", "שקע חשמל", "", "", "שקע מסוג I, מתח 230V. צריך מתאם."),
    place("info", "חירום", "", "", "משטרה, אמבולנס וכיבוי: 000."),
  ],
  dueDates: { "הגשת תקציר": "2027-03-15", "הרשמה ותשלום לכנס": "2027-06-30" },
};
