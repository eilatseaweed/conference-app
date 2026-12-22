import type { Store } from "./store";
import type { Table } from "./types";

// Demo mode keeps everything in this browser. It exists for development and tests.
type Row = { id: string; conference_id?: string };
const key = (table: Table) => `demo:${table}`;
const read = (table: Table): Row[] => JSON.parse(localStorage.getItem(key(table)) ?? "[]");
const write = (table: Table, rows: Row[]) => localStorage.setItem(key(table), JSON.stringify(rows));

function blobs(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("demo-files", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("blobs");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function withBlobs<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await blobs();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction("blobs", mode).objectStore("blobs"));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function demoStore(): Store {
  return {
    demo: true,
    currentUser: async () => ({ id: "demo", email: "", hideHebrewDays: localStorage.getItem("demo:hide-hebrew-days") === "true", fundBudget: localStorage.getItem("demo:fund-budget") ?? "" }),
    onUserChange: () => () => {},
    signIn: async () => {},
    signOut: async () => {},
    setHideHebrewDays: async (hide) => localStorage.setItem("demo:hide-hebrew-days", String(hide)),
    setFundBudget: async (number) => localStorage.setItem("demo:fund-budget", number),
    list: async (table) => read(table) as never,
    async insert(table, rows) {
      const added = rows.map((row) => ({ ...row, id: crypto.randomUUID() }));
      write(table, [...read(table), ...added]);
      return added as never;
    },
    async update(table, id, patch) {
      write(table, read(table).map((row) => (row.id === id ? { ...row, ...patch } : row)));
    },
    async remove(table, id) {
      write(table, read(table).filter((row) => row.id !== id));
      if (table === "conferences")
        for (const child of ["events", "tasks", "files", "expenses", "captures", "places", "forms"] as const)
          write(child, read(child).filter((row) => row.conference_id !== id));
    },
    putBlob: async (path, blob) => void (await withBlobs("readwrite", (s) => s.put(blob, path))),
    blobUrl: async (path) => URL.createObjectURL(await withBlobs<Blob>("readonly", (s) => s.get(path))),
    async removeBlobs(paths) {
      for (const path of paths) await withBlobs("readwrite", (s) => s.delete(path));
    },
  };
}
