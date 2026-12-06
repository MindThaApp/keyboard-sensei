import { STORAGE_PREFIX } from "../config/app";

/** Practice recordings live in this browser's IndexedDB only. Nothing here is ever uploaded. */
export interface RecordingMeta {
  id: string;
  exerciseId: string;
  title: string;
  /** ISO time. */
  createdAt: string;
  durationS: number;
  score: number;
  mimeType: string;
  bytes: number;
}
export interface RecordingRow extends RecordingMeta {
  blob: Blob;
}

const DB = `${STORAGE_PREFIX}-recordings`;
const STORE = "recordings";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(req.result); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
      }),
  );
}

export const recordingsSupported = (): boolean => typeof indexedDB !== "undefined" && typeof MediaRecorder !== "undefined";
export const saveRecording = (row: RecordingRow): Promise<IDBValidKey> => run("readwrite", (s) => s.put(row));
export const deleteRecording = (id: string): Promise<undefined> => run("readwrite", (s) => s.delete(id));
export const clearRecordings = (): Promise<undefined> => run("readwrite", (s) => s.clear());
export async function listRecordings(): Promise<RecordingRow[]> {
  const rows = await run<RecordingRow[]>("readonly", (s) => s.getAll());
  return newestFirst(rows);
}

export const newestFirst = <T extends { createdAt: string }>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** "1.4 MB" / "320 KB". */
export function formatBytes(n: number): string {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
}
export const totalBytes = (rows: readonly { bytes: number }[]): number => rows.reduce((a, r) => a + r.bytes, 0);
export const newId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
