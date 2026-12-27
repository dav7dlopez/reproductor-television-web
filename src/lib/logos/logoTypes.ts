export type LogoSource =
  | "playlist"
  | "tvg-logo"
  | "xtream-stream-icon"
  | "epg-icon"
  | "catalog"
  | "alias"
  | "fallback";

export interface ResolvedChannelLogo {
  url?: string;
  source: LogoSource;
  confidence: number;
  normalizedName: string;
  fallbackText: string;
}

export interface LogoMatchCandidate {
  name: string;
  normalizedName: string;
  url: string;
  sourceCatalog: string;
  countryCode?: string;
}

export interface LogoMatchResult {
  matched: boolean;
  url?: string;
  source: LogoSource;
  confidence: number;
  normalizedName: string;
}

export interface LogoCacheEntry {
  key: string;
  normalizedName: string;
  country: string;
  logoUrl?: string;
  source: LogoSource;
  confidence: number;
  updatedAt: string;
}
