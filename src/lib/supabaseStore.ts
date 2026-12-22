import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { Store, User } from "./store";
import type { Table, Tables } from "./types";

const PAGE = 1000;
const BUCKET = "conference-files";
const MISSING_TABLE = "PGRST205";
/** Kept with the account itself, so they follow the user between devices and are there without a network. */
const HIDE_HEBREW_DAYS = "conf_hide_hebrew_days";
const FUND_BUDGET = "conf_fund_budget";
const LAST_USER = "conf:last-user";
// Prefixed so the app can share a Supabase project with another app.
const remote = (table: Table) => `conf_${table}`;
const cacheKey = (userId: string, table: Table) => `conf:cache:${userId}:${table}`;

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The offline copy is a convenience; a full disk must not break the app.
  }
}

function forgetLocalCopy() {
  Object.keys(localStorage)
    // Notes that were not sent yet exist only here. They are kept under their owner's id until that person signs in again.
    .filter((key) => key.startsWith("conf:") && !key.startsWith("conf:notes:"))
    .forEach((key) => localStorage.removeItem(key));
}

export function supabaseStore(url: string, key: string): Store {
  // Other apps may be served from the same address and use the same project. A key of our own
  // keeps signing in or out here from touching their session, and theirs from opening this app.
  const client = createClient(url, key, { auth: { storageKey: "conf-auth" } });
  const toUser = (u: { id: string; email?: string; user_metadata?: Record<string, unknown> } | undefined | null): User | null =>
    u ? {
      id: u.id, email: u.email ?? "",
      hideHebrewDays: u.user_metadata?.[HIDE_HEBREW_DAYS] === true,
      fundBudget: String(u.user_metadata?.[FUND_BUDGET] ?? ""),
    } : null;
  const fail = (error: { message: string; code?: string } | null) => {
    if (error?.code === MISSING_TABLE || error?.code === "PGRST204" || error?.message.includes("conf_forms_kind_check"))
      throw new Error("מסד הנתונים עוד לא עודכן. צריך להריץ את קובץ העדכון ב־Supabase.");
    if (error) throw new Error(error.message);
  };
  async function saveSetting(name: string, value: unknown) {
    const { data, error } = await client.auth.updateUser({ data: { [name]: value } });
    fail(error);
    writeJson(LAST_USER, toUser(data.user));
  }

  return {
    demo: false,
    async currentUser() {
      const { data, error } = await client.auth.getSession();
      const user = toUser(data.session?.user);
      if (user) writeJson(LAST_USER, user);
      // With no network an expired session cannot refresh; open the saved copy for reading.
      if (!user && error && isAuthRetryableFetchError(error)) return readJson<User>(LAST_USER);
      return user;
    },
    onUserChange(listener) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
          forgetLocalCopy();
          listener(null);
        }
        else if (event === "SIGNED_IN") {
          writeJson(LAST_USER, toUser(session?.user));
          listener(toUser(session?.user));
        }
      });
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, password) {
      fail((await client.auth.signInWithPassword({ email, password })).error);
    },
    async signOut() {
      await client.auth.signOut({ scope: "local" });
      forgetLocalCopy();
    },
    setHideHebrewDays: (hide) => saveSetting(HIDE_HEBREW_DAYS, hide),
    setFundBudget: (number) => saveSetting(FUND_BUDGET, number),
    async list<T extends Table>(table: T) {
      const userId = readJson<User>(LAST_USER)?.id ?? "";
      const data: unknown[] = [];
      let answer;
      // The server returns a limited number of rows at a time.
      do {
        answer = await client.from(remote(table)).select("*").order("created_at").order("id").range(data.length, data.length + PAGE - 1);
        data.push(...(answer.data ?? []));
      } while (answer.data?.length === PAGE);
      const { error, status } = answer;
      if (error) {
        const saved = readJson<Tables[T][]>(cacheKey(userId, table));
        if (status === 0 && saved) return saved;
        // The code can be published before the database update has been run.
        if (error.code === MISSING_TABLE) return [];
        throw new Error(error.message);
      }
      // A reply that arrives after signing out must not leave data on the phone.
      if (userId && readJson<User>(LAST_USER)?.id === userId) writeJson(cacheKey(userId, table), data);
      return data as unknown as Tables[T][];
    },
    async insert(table, rows) {
      if (!rows.length) return [];
      const { data, error } = await client.from(remote(table)).insert(rows as never).select("*");
      fail(error);
      return data as never;
    },
    async update(table, id, patch) {
      fail((await client.from(remote(table)).update(patch as never).eq("id", id).select("id").single()).error);
    },
    async remove(table, id) {
      fail((await client.from(remote(table)).delete().eq("id", id)).error);
    },
    async putBlob(path, blob) {
      fail((await client.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || undefined })).error);
    },
    async blobUrl(path) {
      const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
    async removeBlobs(paths) {
      if (paths.length) fail((await client.storage.from(BUCKET).remove(paths)).error);
    },
  };
}
