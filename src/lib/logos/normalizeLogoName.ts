const REMOVABLE_TOKENS = [
  "|es|",
  "es -",
  " fhd",
  " hd",
  " sd",
  " hevc",
  " uhd",
  " 4k",
];

export function normalizeLogoName(input: string): string {
  if (!input) {
    return "";
  }

  let value = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  for (const token of REMOVABLE_TOKENS) {
    value = value.replaceAll(token, " ");
  }

  value = value
    .replace(/\|es\|/g, " ")
    .replace(/\bes\b\s*[-|:]/g, " ")
    .replace(/[^a-z0-9+ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return value;
}

export function initialsFromChannelName(input: string): string {
  const normalized = normalizeLogoName(input);
  if (!normalized) {
    return "TV";
  }

  if (normalized.includes("movistar") || normalized.startsWith("m+")) {
    return "M+";
  }

  const words = normalized.split(" ").filter(Boolean);
  if (words.length === 1) {
    const word = words[0];
    if (word.length <= 3) {
      return word.toUpperCase();
    }
    return word.slice(0, 2).toUpperCase();
  }

  const joined = words
    .slice(0, 3)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  return joined || "TV";
}
