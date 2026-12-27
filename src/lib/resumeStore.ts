import {
  DailySendStats,
  SavedTailoredResumeMeta,
  StoredBaseResumeMeta,
  UserResumeProfile,
  WorkspaceBackupPayload,
} from "@/lib/types";

const DB_NAME = "hr_outreach_resume_store_v2";
const DB_VERSION = 3;
const PROFILE_STORE = "profiles";
const BASE_STORE = "base_resumes";
const TAILORED_STORE = "tailored_resumes";
const WALLET_STORE = "wallets";
const DAILY_STATS_STORE = "daily_stats";

// In-memory fallback map when IndexedDB is unavailable (namespaced by userKey)
const memoryBytesMap = new Map<string, Uint8Array>();

export function getUserNamespace(email: string | null | undefined): string {
  const clean = email?.trim().toLowerCase();
  return clean ? `user:${clean}` : "user:local";
}

export function getUserStorageKey(
  userKey: string,
  suffix:
    | "profile"
    | "baseResume"
    | "tailoredResumes"
    | "contacts"
    | "summary"
    | "credits"
    | "creditsUsed"
    | "dailyStats"
): string {
  return `${userKey}:${suffix}`;
}

interface StoredWalletRecord {
  key: string; // `${userKey}:credits`
  userKey: string;
  credits: number;
  creditsUsed?: number;
  updatedAt: string;
}

interface StoredDailyStatsRecord {
  key: string; // `${userKey}:dailyStats`
  userKey: string;
  stats: DailySendStats;
  updatedAt: string;
}

interface StoredProfileRecord {
  key: string; // `${userKey}:profile`
  userKey: string;
  profile: UserResumeProfile;
}

interface StoredBaseRecord {
  key: string; // `${userKey}:baseResume`
  userKey: string;
  meta: StoredBaseResumeMeta;
  bytes: ArrayBuffer | null;
}

interface StoredTailoredRecord {
  id: string; // `${userKey}:tailoredResumes:${slug}`
  userKey: string;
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
        if (!db.objectStoreNames.contains(PROFILE_STORE)) {
          db.createObjectStore(PROFILE_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(BASE_STORE)) {
          db.createObjectStore(BASE_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(TAILORED_STORE)) {
          db.createObjectStore(TAILORED_STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(WALLET_STORE)) {
          db.createObjectStore(WALLET_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(DAILY_STATS_STORE)) {
          db.createObjectStore(DAILY_STATS_STORE, { keyPath: "key" });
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

export async function saveUserProfile(
  userKey: string,
  profile: UserResumeProfile
): Promise<void> {
  const storageKey = getUserStorageKey(userKey, "profile");

  try {
    localStorage.setItem(storageKey, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(PROFILE_STORE, "readwrite");
    const record: StoredProfileRecord = {
      key: storageKey,
      userKey,
      profile,
    };
    tx.objectStore(PROFILE_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadUserProfile(
  userKey: string
): Promise<UserResumeProfile | null> {
  const storageKey = getUserStorageKey(userKey, "profile");
  const db = await openDb();

  if (db) {
    const record = await new Promise<StoredProfileRecord | undefined>(
      (resolve) => {
        const tx = db.transaction(PROFILE_STORE, "readonly");
        const req = tx.objectStore(PROFILE_STORE).get(storageKey);
        req.onsuccess = () =>
          resolve(req.result as StoredProfileRecord | undefined);
        req.onerror = () => resolve(undefined);
      }
    );
    if (record?.profile) {
      return record.profile;
    }
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) return JSON.parse(raw) as UserResumeProfile;
  } catch {
    // ignore
  }
  return null;
}

export async function saveBaseResume(
  userKey: string,
  meta: StoredBaseResumeMeta,
  bytes: Uint8Array | null
): Promise<void> {
  const storageKey = getUserStorageKey(userKey, "baseResume");

  if (bytes) {
    memoryBytesMap.set(storageKey, bytes);
  } else {
    memoryBytesMap.delete(storageKey);
  }

  try {
    localStorage.setItem(storageKey, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(BASE_STORE, "readwrite");
    const record: StoredBaseRecord = {
      key: storageKey,
      userKey,
      meta,
      bytes: bytes ? toArrayBuffer(bytes) : null,
    };
    tx.objectStore(BASE_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadBaseResume(userKey: string): Promise<{
  meta: StoredBaseResumeMeta | null;
  bytes: Uint8Array | null;
}> {
  const storageKey = getUserStorageKey(userKey, "baseResume");
  const db = await openDb();

  if (db) {
    const record = await new Promise<StoredBaseRecord | undefined>(
      (resolve) => {
        const tx = db.transaction(BASE_STORE, "readonly");
        const req = tx.objectStore(BASE_STORE).get(storageKey);
        req.onsuccess = () =>
          resolve(req.result as StoredBaseRecord | undefined);
        req.onerror = () => resolve(undefined);
      }
    );

    if (record?.meta) {
      const bytes = record.bytes ? new Uint8Array(record.bytes) : null;
      if (bytes) memoryBytesMap.set(storageKey, bytes);
      return { meta: record.meta, bytes };
    }
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const meta = JSON.parse(raw) as StoredBaseResumeMeta;
      return { meta, bytes: memoryBytesMap.get(storageKey) ?? null };
    }
  } catch {
    // ignore
  }
  return { meta: null, bytes: null };
}

export function buildTailoredRecordId(
  userKey: string,
  companyName: string
): string {
  const companySlug = companyName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${getUserStorageKey(userKey, "tailoredResumes")}:${
    companySlug || "company"
  }`;
}

export async function saveTailoredResume(
  userKey: string,
  meta: SavedTailoredResumeMeta,
  bytes: Uint8Array
): Promise<void> {
  const lsKey = getUserStorageKey(userKey, "tailoredResumes");
  memoryBytesMap.set(meta.id, bytes);

  try {
    const existingRaw = localStorage.getItem(lsKey);
    const existing: SavedTailoredResumeMeta[] = existingRaw
      ? (JSON.parse(existingRaw) as SavedTailoredResumeMeta[])
      : [];
    const filtered = existing.filter((item) => item.id !== meta.id);
    filtered.unshift(meta);
    localStorage.setItem(lsKey, JSON.stringify(filtered));
  } catch {
    // ignore
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(TAILORED_STORE, "readwrite");
    const record: StoredTailoredRecord = {
      id: meta.id,
      userKey,
      meta,
      bytes: toArrayBuffer(bytes),
    };
    tx.objectStore(TAILORED_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadAllTailoredResumesMeta(
  userKey: string
): Promise<SavedTailoredResumeMeta[]> {
  const lsKey = getUserStorageKey(userKey, "tailoredResumes");
  const db = await openDb();

  if (db) {
    const records = await new Promise<StoredTailoredRecord[]>((resolve) => {
      const tx = db.transaction(TAILORED_STORE, "readonly");
      const req = tx.objectStore(TAILORED_STORE).getAll();
      req.onsuccess = () =>
        resolve((req.result as StoredTailoredRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });

    const userRecords = records.filter((r) => r.userKey === userKey);
    if (userRecords.length > 0) {
      for (const r of userRecords) {
        if (r.bytes) memoryBytesMap.set(r.id, new Uint8Array(r.bytes));
      }
      return userRecords
        .map((r) => r.meta)
        .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
    }
  }

  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedTailoredResumeMeta[];
      return parsed.filter((m) => m.userKey === userKey);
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

export async function deleteTailoredResume(
  userKey: string,
  id: string
): Promise<void> {
  const lsKey = getUserStorageKey(userKey, "tailoredResumes");
  memoryBytesMap.delete(id);

  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      const list = JSON.parse(raw) as SavedTailoredResumeMeta[];
      localStorage.setItem(
        lsKey,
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

export async function saveUserCredits(
  userKey: string,
  credits: number,
  creditsUsed?: number
): Promise<void> {
  const safeCredits = Math.max(0, Math.floor(credits));
  const storageKey = getUserStorageKey(userKey, "credits");
  const usedKey = getUserStorageKey(userKey, "creditsUsed");

  try {
    localStorage.setItem(storageKey, String(safeCredits));
    if (creditsUsed !== undefined) {
      localStorage.setItem(usedKey, String(Math.max(0, Math.floor(creditsUsed))));
    }
  } catch {
    // ignore storage quota errors
  }

  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(WALLET_STORE, "readwrite");
    const store = tx.objectStore(WALLET_STORE);
    const getReq = store.get(storageKey);
    getReq.onsuccess = () => {
      const prev = getReq.result as StoredWalletRecord | undefined;
      const record: StoredWalletRecord = {
        key: storageKey,
        userKey,
        credits: safeCredits,
        creditsUsed:
          creditsUsed !== undefined
            ? Math.max(0, Math.floor(creditsUsed))
            : prev?.creditsUsed ?? 0,
        updatedAt: new Date().toISOString(),
      };
      store.put(record);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadUserWallet(userKey: string): Promise<{
  credits: number;
  creditsUsed: number;
}> {
  const storageKey = getUserStorageKey(userKey, "credits");
  const usedKey = getUserStorageKey(userKey, "creditsUsed");
  const db = await openDb();

  if (db) {
    const record = await new Promise<StoredWalletRecord | undefined>(
      (resolve) => {
        const tx = db.transaction(WALLET_STORE, "readonly");
        const req = tx.objectStore(WALLET_STORE).get(storageKey);
        req.onsuccess = () =>
          resolve(req.result as StoredWalletRecord | undefined);
        req.onerror = () => resolve(undefined);
      }
    );
    if (record && Number.isFinite(record.credits)) {
      return {
        credits: Math.max(0, Math.floor(record.credits)),
        creditsUsed: Math.max(0, Math.floor(record.creditsUsed ?? 0)),
      };
    }
  }

  let credits = 0;
  let creditsUsed = 0;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null && Number.isFinite(Number(raw))) {
      credits = Math.max(0, Math.floor(Number(raw)));
    }
    const rawUsed = localStorage.getItem(usedKey);
    if (rawUsed !== null && Number.isFinite(Number(rawUsed))) {
      creditsUsed = Math.max(0, Math.floor(Number(rawUsed)));
    }
  } catch {
    // ignore
  }
  return { credits, creditsUsed };
}

export async function loadUserCredits(userKey: string): Promise<number> {
  const wallet = await loadUserWallet(userKey);
  return wallet.credits;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createDefaultDailyStats(): DailySendStats {
  return {
    date: getTodayDateKey(),
    sentCount: 0,
    dailyLimit: 25,
    history: {},
  };
}

function normalizeDailyStats(stats: DailySendStats): DailySendStats {
  const today = getTodayDateKey();
  const history = { ...(stats.history ?? {}) };
  const dailyLimit = Math.min(
    50,
    Math.max(5, Math.floor(stats.dailyLimit || 25))
  );

  if (stats.date !== today) {
    return {
      date: today,
      sentCount: history[today] ?? 0,
      dailyLimit,
      history,
    };
  }

  return {
    date: today,
    sentCount: Math.max(0, Math.floor(stats.sentCount || 0)),
    dailyLimit,
    history,
  };
}

export async function saveDailySendStats(
  userKey: string,
  stats: DailySendStats
): Promise<DailySendStats> {
  const normalized = normalizeDailyStats(stats);
  const storageKey = getUserStorageKey(userKey, "dailyStats");

  try {
    localStorage.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // ignore
  }

  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(DAILY_STATS_STORE, "readwrite");
      const record: StoredDailyStatsRecord = {
        key: storageKey,
        userKey,
        stats: normalized,
        updatedAt: new Date().toISOString(),
      };
      tx.objectStore(DAILY_STATS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  return normalized;
}

export async function loadDailySendStats(
  userKey: string
): Promise<DailySendStats> {
  const storageKey = getUserStorageKey(userKey, "dailyStats");
  const db = await openDb();

  if (db) {
    const record = await new Promise<StoredDailyStatsRecord | undefined>(
      (resolve) => {
        const tx = db.transaction(DAILY_STATS_STORE, "readonly");
        const req = tx.objectStore(DAILY_STATS_STORE).get(storageKey);
        req.onsuccess = () =>
          resolve(req.result as StoredDailyStatsRecord | undefined);
        req.onerror = () => resolve(undefined);
      }
    );
    if (record?.stats) {
      return normalizeDailyStats(record.stats);
    }
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      return normalizeDailyStats(JSON.parse(raw) as DailySendStats);
    }
  } catch {
    // ignore
  }
  return createDefaultDailyStats();
}

export function parseWorkspaceBackupJson(
  rawJson: string
): WorkspaceBackupPayload {
  const parsed = JSON.parse(rawJson) as Partial<WorkspaceBackupPayload>;
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.contacts)) {
    throw new Error(
      "Invalid workspace backup file. Expected a valid .json backup exported from HR Outreach Workspace."
    );
  }
  return {
    version: 1,
    exportedAt:
      typeof parsed.exportedAt === "string"
        ? parsed.exportedAt
        : new Date().toISOString(),
    userEmail: typeof parsed.userEmail === "string" ? parsed.userEmail : null,
    contacts: parsed.contacts,
    importedSummary: parsed.importedSummary ?? null,
    userProfile: parsed.userProfile ?? null,
    outreachNotes:
      typeof parsed.outreachNotes === "string" ? parsed.outreachNotes : "",
    dailyStats: parsed.dailyStats
      ? normalizeDailyStats(parsed.dailyStats)
      : createDefaultDailyStats(),
  };
}
