import type { LogoCacheEntry } from "@/lib/logos/logoTypes";

const CACHE_KEY = "iptvweb.logo-resolution-cache.v1";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const memoryCache = new Map<string, LogoCacheEntry>();
let loadedFromStorage = false;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function loadOnceFromStorage() {
  if (!canUseStorage() || loadedFromStorage) {
    return;
  }
  loadedFromStorage = true;

  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as LogoCacheEntry[];
    const now = Date.now();
    for (const entry of parsed) {
      const age = now - new Date(entry.updatedAt).getTime();
      if (age >= 0 && age <= CACHE_TTL_MS) {
        memoryCache.set(entry.key, entry);
      }
    }
  } catch {
    // Ignore corrupted cache.
  }
}

function persistToStorage() {
  if (!canUseStorage()) {
    return;
  }

  try {
    const entries = Array.from(memoryCache.values()).slice(-1500);
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entries));
  } catch {
    // Storage quota can fail; ignore safely.
  }
}

export function getCachedLogoEntry(key: string): LogoCacheEntry | undefined {
  loadOnceFromStorage();
  const entry = memoryCache.get(key);
  if (!entry) {
    return undefined;
  }

  const age = Date.now() - new Date(entry.updatedAt).getTime();
  if (age < 0 || age > CACHE_TTL_MS) {
    memoryCache.delete(key);
    persistToStorage();
    return undefined;
  }

  return entry;
}

export function setCachedLogoEntry(entry: LogoCacheEntry): void {
  loadOnceFromStorage();
  memoryCache.set(entry.key, entry);
  persistToStorage();
}
