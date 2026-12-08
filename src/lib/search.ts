/**
 * The command palette's matching: every word must appear in the label/hint/keywords, or be a known
 * synonym. Hebrew and English are mixed deliberately; people search in the language they think in.
 */
const STOP = new Set([
  "a",
  "an",
  "the",
  "to",
  "my",
  "i",
  "do",
  "does",
  "how",
  "can",
  "turn",
  "on",
  "off",
  "change",
  "open",
  "go",
  "set",
  "and",
  "of",
  "for",
  "in",
  "with",
  "את",
  "של",
  "ל",
  "על",
  "איך",
  "איפה",
  "אני",
  "צריך",
  "רוצה",
  "תפתח",
  "פתח",
  "שנה",
  "הפעל",
  "כבה",
]);

const SYNONYMS: Record<string, string[]> = {
  currency: ["currencies", "forex", "rate", "מטבע", "מטבעות", "שער", "דולר"],
  bank: ["banking", "connection", "connections", "scraper", "בנק", "חיבור", "חיבורים"],
  lock: ["privacy", "pin", "passphrase", "app lock", "נעילה", "סיסמה", "פרטיות"],
  privacy: ["lock", "private", "פרטיות", "נעילה"],
  backup: ["data", "restore", "export", "snapshot", "גיבוי", "שחזור", "ייצוא"],
  ai: ["provider", "claude", "openai", "gemini", "ollama", "בינה", "ספק", "מודל"],
  provider: ["ai", "ספק", "מודל"],
  import: ["file", "csv", "statement", "sheet", "ייבוא", "קובץ", "דף"],
  household: ["family", "members", "workspace", "משק בית", "משפחה", "חברים"],
  pension: ["retirement", "fund", "investments", "פנסיה", "גמל", "השקעות"],
  tax: ["taxes", "מס", "מיסים"],
  vault: ["documents", "receipts", "safe", "כספת", "מסמכים", "קבלות"],
  subscription: ["recurring", "מנוי", "מנויים", "הוראות קבע"],
  budget: ["budgets", "תקציב", "תקציבים"],
  transaction: ["transactions", "תנועות", "עסקאות"],
};
const STOP_PREFIX = /^(?:ה|ו|ב|ל|מ|ש|כ)/u;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/["'`.,:;!?()|[\]{}<>/\\_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function words(query: string): string[] {
  return normalize(query)
    .split(" ")
    .filter((word) => word.length > 0 && !STOP.has(word));
}

function variants(word: string): string[] {
  const out = new Set([word]);
  if (word.length > 3 && STOP_PREFIX.test(word)) out.add(word.slice(1));
  const synonyms = SYNONYMS[word];
  if (synonyms) for (const synonym of synonyms) out.add(synonym);
  return [...out];
}

export function matchesSearch(query: string, fields: (string | undefined)[]): boolean {
  const haystack = normalize(fields.filter(Boolean).join(" "));
  const queryWords = words(query);
  if (queryWords.length === 0) return true;
  return queryWords.every((word) =>
    variants(word).some((variant) => haystack.includes(normalize(variant))),
  );
}
