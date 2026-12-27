import { getCachedLogoEntry, setCachedLogoEntry } from "@/lib/logos/logoCache";
import { getSpanishLogoCatalog } from "@/lib/logos/logoCatalogSources";
import { initialsFromChannelName, normalizeLogoName } from "@/lib/logos/normalizeLogoName";
import { SPANISH_LOGO_ALIASES } from "@/lib/logos/spanishLogoAliases";
import type { LogoMatchCandidate, LogoMatchResult, ResolvedChannelLogo } from "@/lib/logos/logoTypes";
import type { IPTVChannel } from "@/types/channel";

interface ResolveLogoOptions {
  epgIcon?: string;
  onlySpainCatalog?: boolean;
}

function isValidLogoUrl(url?: string): boolean {
  if (!url) {
    return false;
  }
  return /^(https?:)?\/\//i.test(url) || url.startsWith("data:image/") || url.startsWith("/");
}

function hasSpainCountry(channel: IPTVChannel): boolean {
  const country = `${channel.country} ${channel.countryCode ?? ""}`.toLowerCase();
  return /\bespana\b|\bespaña\b|\bspain\b|\bes\b/.test(country) || channel.countryCode?.toUpperCase() === "ES";
}

function createCacheKey(channel: IPTVChannel, normalizedName: string): string {
  return `${channel.countryCode ?? channel.country}:${normalizedName}`.toLowerCase();
}

function matchByAlias(normalizedName: string, catalog: LogoMatchCandidate[]): LogoMatchResult | undefined {
  for (const aliases of Object.values(SPANISH_LOGO_ALIASES)) {
    const normalizedAliases = aliases.map((value) => normalizeLogoName(value));
    if (!normalizedAliases.some((alias) => alias === normalizedName || normalizedName.includes(alias) || alias.includes(normalizedName))) {
      continue;
    }

    const found = catalog.find((candidate) => normalizedAliases.includes(candidate.normalizedName));
    if (!found) {
      continue;
    }

    return {
      matched: true,
      source: "alias",
      url: found.url,
      normalizedName,
      confidence: 0.93,
    };
  }

  return undefined;
}

function matchFromCatalog(normalizedName: string, catalog: LogoMatchCandidate[]): LogoMatchResult {
  const exact = catalog.find((item) => item.normalizedName === normalizedName);
  if (exact) {
    return { matched: true, source: "catalog", url: exact.url, normalizedName, confidence: 0.95 };
  }

  const alias = matchByAlias(normalizedName, catalog);
  if (alias) {
    return alias;
  }

  const normalizedTokens = normalizedName.split(" ").filter(Boolean);
  if (normalizedTokens.length === 0) {
    return { matched: false, source: "fallback", normalizedName, confidence: 0 };
  }

  let best: LogoMatchCandidate | undefined;
  let bestScore = 0;
  for (const candidate of catalog) {
    const candidateTokens = candidate.normalizedName.split(" ").filter(Boolean);
    const common = normalizedTokens.filter((token) => candidateTokens.includes(token)).length;
    const score = common / Math.max(normalizedTokens.length, candidateTokens.length);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (best && bestScore >= 0.72) {
    return {
      matched: true,
      source: "catalog",
      url: best.url,
      normalizedName,
      confidence: Math.min(0.9, bestScore),
    };
  }

  return { matched: false, source: "fallback", normalizedName, confidence: 0 };
}

export async function resolveChannelLogo(
  channel: IPTVChannel,
  options: ResolveLogoOptions = {},
): Promise<ResolvedChannelLogo> {
  const normalizedName = normalizeLogoName(channel.tvgName || channel.name);
  const fallbackText = initialsFromChannelName(channel.name);

  if (isValidLogoUrl(channel.logo)) {
    return { url: channel.logo, source: "playlist", confidence: 1, normalizedName, fallbackText };
  }

  if (isValidLogoUrl(channel.tvgLogo)) {
    return {
      url: channel.tvgLogo,
      source: channel.sourceType === "xtream" ? "xtream-stream-icon" : "tvg-logo",
      confidence: 0.98,
      normalizedName,
      fallbackText,
    };
  }

  if (isValidLogoUrl(options.epgIcon)) {
    return { url: options.epgIcon, source: "epg-icon", confidence: 0.88, normalizedName, fallbackText };
  }

  if (options.onlySpainCatalog !== false && !hasSpainCountry(channel)) {
    return { source: "fallback", confidence: 0, normalizedName, fallbackText };
  }

  const cacheKey = createCacheKey(channel, normalizedName);
  const cached = getCachedLogoEntry(cacheKey);
  if (cached) {
    return {
      url: cached.logoUrl,
      source: cached.source,
      confidence: cached.confidence,
      normalizedName,
      fallbackText,
    };
  }

  const catalog = await getSpanishLogoCatalog();
  const match = matchFromCatalog(normalizedName, catalog);

  setCachedLogoEntry({
    key: cacheKey,
    normalizedName,
    country: channel.countryCode ?? channel.country,
    logoUrl: match.url,
    source: match.source,
    confidence: match.confidence,
    updatedAt: new Date().toISOString(),
  });

  return {
    url: match.url,
    source: match.source,
    confidence: match.confidence,
    normalizedName,
    fallbackText,
  };
}
