import type { Card } from "./card";
import type { Diary } from "./diary";
import type { ExpenseForm } from "./expenseForm";
import type { Institution, TravelRequest } from "./request";

export type Conference = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  city: string;
  country: string;
  venue: string;
  website: string;
  notes: string;
};

export type EventKind = "session" | "my_talk" | "travel" | "deadline" | "social" | "other";
export type ConfEvent = {
  id: string;
  conference_id: string;
  kind: EventKind;
  title: string;
  date: string;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  location: string;
  notes: string;
  important: boolean;
};

export type TaskCategory = "documents" | "travel" | "conference" | "packing" | "after";
export type Task = {
  id: string;
  conference_id: string;
  category: TaskCategory;
  title: string;
  due_date: string | null;
  done: boolean;
  position: number;
};

export type FileCategory = "talk" | "poster" | "abstract" | "travel" | "other" | "receipt" | "capture";
export type StoredFile = {
  id: string;
  conference_id: string;
  category: FileCategory;
  name: string;
  path: string;
  mime: string;
  size: number;
  /** The documented talk or poster this photo or recording belongs to. */
  capture_id: string | null;
};

export type ExpenseCategory =
  | "flight" | "domestic_flight" | "lodging" | "transport" | "car" | "car_insurance" | "fuel" | "food" | "registration" | "insurance" | "visa" | "communication" | "other";
export type Expense = {
  id: string;
  conference_id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  currency: string;
  /** Shekels for one unit of the currency; null until known. */
  rate: number | null;
  paid_by: "me" | "institute" | "other";
  /** Who paid, when it is "other". Missing until database update 4 has run. */
  payer_name?: string;
  receipt_id: string | null;
};

export type CaptureKind = "talk" | "poster" | "conversation";
export type Capture = {
  id: string;
  conference_id: string;
  kind: CaptureKind;
  title: string;
  date: string;
  topic: string;
  people: string;
  affiliation: string;
  email: string;
  link: string;
  notes: string;
  important: boolean;
  /** Both are missing until database update 5 has run, and are sent only when set. */
  ideas?: string;
  event_id?: string | null;
};

export type PlaceKind = "venue" | "lodging" | "transport" | "food" | "sight" | "info";
export type Place = {
  id: string;
  conference_id: string;
  kind: PlaceKind;
  name: string;
  address: string;
  link: string;
  notes: string;
};

export type Forms = { request: TravelRequest; expenses: ExpenseForm; diary: Diary };
export type FormKind = keyof Forms;
export type SavedForm = { [K in FormKind]: { id: string; conference_id: string; kind: K; data: Forms[K] } }[FormKind];

export type Tables = {
  conferences: Conference; events: ConfEvent; tasks: Task; files: StoredFile;
  expenses: Expense; captures: Capture; places: Place;
  institutions: { id: string; data: Institution };
  forms: SavedForm;
  cards: { id: string; data: Card };
};
export type Table = keyof Tables;
export type Draft<T> = Omit<T, "id">;

export const EVENT_KINDS: Record<EventKind, string> = {
  session: "סשן",
  my_talk: "ההצגה שלי",
  travel: "נסיעה",
  deadline: "מועד אחרון",
  social: "אירוע חברתי",
  other: "אחר",
};
export const TASK_CATEGORIES: Record<TaskCategory, string> = {
  documents: "מסמכים ואישורים",
  conference: "הכנס",
  travel: "נסיעה ולינה",
  packing: "לפני היציאה",
  after: "אחרי הכנס",
};
/** Categories offered in the files tab. Receipts and captures have tabs of their own. */
export const FILE_CATEGORIES: Record<Exclude<FileCategory, "receipt" | "capture">, string> = {
  talk: "הרצאה",
  poster: "פוסטר",
  abstract: "תקציר",
  travel: "מסמך נסיעה",
  other: "אחר",
};
export const EXPENSE_CATEGORIES: Record<ExpenseCategory, string> = {
  flight: "טיסות",
  domestic_flight: "טיסות פנים",
  lodging: "לינה",
  transport: "מוניות ותחבורה ציבורית",
  car: "השכרת רכב",
  car_insurance: "ביטוח רכב",
  fuel: "דלק וחנייה",
  food: "אוכל",
  registration: "דמי הרשמה",
  insurance: "ביטוח נסיעות",
  visa: "ויזה",
  communication: "תקשורת",
  other: "אחר",
};
export const PAID_BY: Record<Expense["paid_by"], string> = { me: "מגיש/ת הדו״ח", institute: "כרטיס אשראי חיא״ל", other: "אחר" };
export const CAPTURE_KINDS: Record<CaptureKind, string> = { talk: "הרצאה", poster: "פוסטר", conversation: "שיחה" };
export const PLACE_KINDS: Record<PlaceKind, string> = {
  venue: "מקום הכנס",
  lodging: "לינה",
  transport: "תחבורה",
  food: "אוכל",
  sight: "מה לעשות",
  info: "טוב לדעת",
};
