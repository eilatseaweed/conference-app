import type { Draft, Table, Tables } from "./types";

export type User = { id: string; email: string; /** Shabbat and holidays are marked unless the user turned them off. */ hideHebrewDays?: boolean; /** The budget number of the user's own study fund. Personal, so it never appears in the code. */ fundBudget?: string };

/** What the screens need from storage. Implemented by Supabase and by a local demo. */
export interface Store {
  readonly demo: boolean;
  currentUser(): Promise<User | null>;
  onUserChange(listener: (user: User | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  setHideHebrewDays(hide: boolean): Promise<void>;
  setFundBudget(number: string): Promise<void>;
  list<T extends Table>(table: T): Promise<Tables[T][]>;
  insert<T extends Table>(table: T, rows: Draft<Tables[T]>[]): Promise<Tables[T][]>;
  update<T extends Table>(table: T, id: string, patch: Partial<Draft<Tables[T]>>): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  putBlob(path: string, blob: Blob): Promise<void>;
  blobUrl(path: string): Promise<string>;
  removeBlobs(paths: string[]): Promise<void>;
}
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
