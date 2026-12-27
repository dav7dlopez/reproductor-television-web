import { normalizeLogoName } from "@/lib/logos/normalizeLogoName";
import type { LogoMatchCandidate } from "@/lib/logos/logoTypes";

interface RawIptvOrgChannel {
  name?: string;
  logo?: string;
  country?: string;
}

interface RawJarubaChannel {
  name?: string;
  logo?: string;
  country?: string;
  countries?: string[];
}

const CATALOG_STORAGE_KEY = "iptvweb.logo-catalog.es.v1";
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;
let memoryCatalog: LogoMatchCandidate[] | undefined;
let memoryCatalogFetchedAt = 0;
let inflightPromise: Promise<LogoMatchCandidate[]> | undefined;

const CATALOG_SOURCES = [
  {
    id: "iptv-org",
    url: "https://raw.githubusercontent.com/iptv-org/database/master/data/channels.json",
    parser: parseIptvOrg,
  },
  {
    id: "jaruba",
    url: "https://raw.githubusercontent.com/jaruba/channel-logos/master/channels.json",
    parser: parseJaruba,
  },
] as const;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function loadCatalogFromStorage(): LogoMatchCandidate[] | undefined {
  if (!canUseStorage()) {
    return undefined;
  }

  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) {
      return undefined;
    }
    const parsed = JSON.parse(raw) as { fetchedAt: number; entries: LogoMatchCandidate[] };
    const age = Date.now() - parsed.fetchedAt;
    if (age < 0 || age > CATALOG_TTL_MS) {
      return undefined;
    }
    memoryCatalogFetchedAt = parsed.fetchedAt;
    return parsed.entries;
  } catch {
    return undefined;
  }
}

function persistCatalog(entries: LogoMatchCandidate[]): void {
  if (!canUseStorage()) {
    return;
  }

  try {
    window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify({ fetchedAt: Date.now(), entries }));
  } catch {
    // Ignore storage failures.
  }
}

function withTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { cache: "no-store", signal: controller.signal })
    .finally(() => window.clearTimeout(timeout));
}

function parseIptvOrg(raw: unknown, sourceId: string): LogoMatchCandidate[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const entries: LogoMatchCandidate[] = [];
  for (const row of raw as RawIptvOrgChannel[]) {
    if (!row?.name || !row.logo || !row.country) {
      continue;
    }
    if (row.country.toUpperCase() !== "ES") {
      continue;
    }
    const normalizedName = normalizeLogoName(row.name);
    if (!normalizedName) {
      continue;
    }
    entries.push({
      name: row.name,
      normalizedName,
      url: row.logo,
      sourceCatalog: sourceId,
      countryCode: "ES",
    });
  }
  return entries;
}

function parseJaruba(raw: unknown, sourceId: string): LogoMatchCandidate[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const entries: LogoMatchCandidate[] = [];
  for (const row of raw as RawJarubaChannel[]) {
    if (!row?.name || !row.logo) {
      continue;
    }

    const countries = (row.countries ?? []).map((value) => value.toUpperCase());
    const country = row.country?.toUpperCase();
    const isSpanish = country === "ES" || countries.includes("ES") || row.name.toLowerCase().includes("spain");
    if (!isSpanish) {
      continue;
    }

    const normalizedName = normalizeLogoName(row.name);
    if (!normalizedName) {
      continue;
    }

    entries.push({
      name: row.name,
      normalizedName,
      url: row.logo,
      sourceCatalog: sourceId,
      countryCode: "ES",
    });
  }

  return entries;
}

export async function getSpanishLogoCatalog(): Promise<LogoMatchCandidate[]> {
  const now = Date.now();
  if (memoryCatalog && now - memoryCatalogFetchedAt <= CATALOG_TTL_MS) {
    return memoryCatalog;
  }

  const stored = loadCatalogFromStorage();
  if (stored && stored.length > 0) {
    memoryCatalog = stored;
    return stored;
  }

  if (typeof window === "undefined") {
    return [];
  }

  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    const allEntries: LogoMatchCandidate[] = [];

    for (const source of CATALOG_SOURCES) {
      try {
        const response = await withTimeout(source.url);
        if (!response.ok) {
          continue;
        }
        const raw = (await response.json()) as unknown;
        allEntries.push(...source.parser(raw, source.id));
      } catch {
        // Fail silently and try next source.
      }
    }

    const dedup = new Map<string, LogoMatchCandidate>();
    for (const entry of allEntries) {
      const key = `${entry.normalizedName}:${entry.url}`;
      if (!dedup.has(key)) {
        dedup.set(key, entry);
      }
    }

    const resolved = Array.from(dedup.values());
    memoryCatalog = resolved;
    memoryCatalogFetchedAt = Date.now();
    persistCatalog(resolved);
    return resolved;
  })();

  try {
    return await inflightPromise;
  } finally {
    inflightPromise = undefined;
  }
}
