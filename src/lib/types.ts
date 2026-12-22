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

export type FileCategory = "talk" | "poster" | "abstract" | "travel" | "other";
export type StoredFile = {
  id: string;
  conference_id: string;
  category: FileCategory;
  name: string;
  path: string;
  mime: string;
  size: number;
};

export type Tables = { conferences: Conference; events: ConfEvent; tasks: Task; files: StoredFile };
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
export const FILE_CATEGORIES: Record<FileCategory, string> = {
  talk: "הרצאה",
  poster: "פוסטר",
  abstract: "תקציר",
  travel: "מסמך נסיעה",
  other: "אחר",
};
