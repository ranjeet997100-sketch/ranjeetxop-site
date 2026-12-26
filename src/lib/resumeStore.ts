import {
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
} from "@/lib/types";

const DB_NAME = "hr_outreach_resume_store_v1";
const DB_VERSION = 1;
const BASE_STORE = "base_resume";
const TAILORED_STORE = "tailored_resumes";

const LS_BASE_META_KEY = "hr_outreach_base_resume_meta_v2";
const LS_TAILORED_META_KEY = "hr_outreach_tailored_resumes_meta_v2";

// In-memory fallback map when IndexedDB is unavailable (e.g., restricted private mode)
const memoryBytesMap = new Map<string, Uint8Array>();

interface StoredBaseRecord {
  key: "current";
  meta: StoredBaseResumeMeta;
  bytes: ArrayBuffer | null;
}

interface StoredTailoredRecord {
  id: string;
  meta: SavedTailoredResumeMeta;
  bytes: ArrayBuffer;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BASE_STORE)) {
          db.createObjectStore(BASE_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(TAILORED_STORE)) {
          db.createObjectStore(TAILORED_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function saveBaseResume(
  meta: StoredBaseResumeMeta,
  bytes: Uint8Array | null
): Promise<void> {
  if (bytes) {
    memoryBytesMap.set("base:current", bytes);
  } else {
    memoryBytesMap.delete("base:current");
  }

  try {
    localStorage.setItem(LS_BASE_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(BASE_STORE, "readwrite");
    const store = tx.objectStore(BASE_STORE);
    const record: StoredBaseRecord = {
      key: "current",
      meta,
      bytes: bytes ? toArrayBuffer(bytes) : null,
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadBaseResume(): Promise<{
  meta: StoredBaseResumeMeta | null;
  bytes: Uint8Array | null;
}> {
  const db = await openDb();
  if (db) {
    const record = await new Promise<StoredBaseRecord | undefined>((resolve) => {
      const tx = db.transaction(BASE_STORE, "readonly");
      const req = tx.objectStore(BASE_STORE).get("current");
      req.onsuccess = () => resolve(req.result as StoredBaseRecord | undefined);
      req.onerror = () => resolve(undefined);
    });

    if (record?.meta) {
      const bytes = record.bytes ? new Uint8Array(record.bytes) : null;
      if (bytes) memoryBytesMap.set("base:current", bytes);
      return { meta: record.meta, bytes };
    }
  }

  // Fallback to localStorage metadata + memory bytes
  try {
    const raw = localStorage.getItem(LS_BASE_META_KEY);
    if (raw) {
      const meta = JSON.parse(raw) as StoredBaseResumeMeta;
      return { meta, bytes: memoryBytesMap.get("base:current") ?? null };
    }
  } catch {
    // ignore
  }
  return { meta: null, bytes: null };
}

export async function saveTailoredResume(
  meta: SavedTailoredResumeMeta,
  bytes: Uint8Array
): Promise<void> {
  memoryBytesMap.set(meta.id, bytes);

  // Sync metadata list in localStorage as fallback
  try {
    const existingRaw = localStorage.getItem(LS_TAILORED_META_KEY);
    const existing: SavedTailoredResumeMeta[] = existingRaw
      ? (JSON.parse(existingRaw) as SavedTailoredResumeMeta[])
      : [];
    const filtered = existing.filter((item) => item.id !== meta.id);
    filtered.unshift(meta);
    localStorage.setItem(LS_TAILORED_META_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(TAILORED_STORE, "readwrite");
    const store = tx.objectStore(TAILORED_STORE);
    const record: StoredTailoredRecord = {
      id: meta.id,
      meta,
      bytes: toArrayBuffer(bytes),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadAllTailoredResumesMeta(): Promise<
  SavedTailoredResumeMeta[]
> {
  const db = await openDb();
  if (db) {
    const records = await new Promise<StoredTailoredRecord[]>((resolve) => {
      const tx = db.transaction(TAILORED_STORE, "readonly");
      const req = tx.objectStore(TAILORED_STORE).getAll();
      req.onsuccess = () =>
        resolve((req.result as StoredTailoredRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });

    if (records.length > 0) {
      for (const r of records) {
        if (r.bytes) memoryBytesMap.set(r.id, new Uint8Array(r.bytes));
      }
      return records
        .map((r) => r.meta)
        .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
    }
  }

  try {
    const raw = localStorage.getItem(LS_TAILORED_META_KEY);
    if (raw) {
      return JSON.parse(raw) as SavedTailoredResumeMeta[];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function loadTailoredResumeBytes(
  id: string
): Promise<Uint8Array | null> {
  const cached = memoryBytesMap.get(id);
  if (cached) return cached;

  const db = await openDb();
  if (!db) return null;

  const record = await new Promise<StoredTailoredRecord | undefined>(
    (resolve) => {
      const tx = db.transaction(TAILORED_STORE, "readonly");
      const req = tx.objectStore(TAILORED_STORE).get(id);
      req.onsuccess = () =>
        resolve(req.result as StoredTailoredRecord | undefined);
      req.onerror = () => resolve(undefined);
    }
  );

  if (record?.bytes) {
    const bytes = new Uint8Array(record.bytes);
    memoryBytesMap.set(id, bytes);
    return bytes;
  }
  return null;
}

export async function deleteTailoredResume(id: string): Promise<void> {
  memoryBytesMap.delete(id);

  try {
    const raw = localStorage.getItem(LS_TAILORED_META_KEY);
    if (raw) {
      const list = JSON.parse(raw) as SavedTailoredResumeMeta[];
      localStorage.setItem(
        LS_TAILORED_META_KEY,
        JSON.stringify(list.filter((item) => item.id !== id))
      );
    }
  } catch {
    // ignore
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(TAILORED_STORE, "readwrite");
    tx.objectStore(TAILORED_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
