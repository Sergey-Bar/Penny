import "server-only";

import type { PipToolResult } from "@/lib/pip";

const AMOUNT_RE =
  /(?:₪|ש["״]?ח|ils|nis|shekels?)?\s*([-+]?\d[\d,.]*)\s*(אלף|מיליון|מליון|thousand|million|k\b|m\b)?\s*(?:₪|ש["״]?ח|ils|nis|shekels?|%)?/gi;
const MILLION_RE = /^(?:מיליון|מליון|million|m)$/i;
const CURRENCY_RE = /₪|ש["״]?ח|\bils\b|\bnis\b|\bshekels?\b/i;

function collectNumbers(value: unknown, out: Set<number>, depth = 0): void {
  if (depth > 8 || value == null) return;
  if (typeof value === "number" && Number.isFinite(value)) {
    out.add(Math.round(value * 100) / 100);
    return;
  }
  if (typeof value === "string") {
    const matches = value.match(/\d[\d,.]*/g);
    if (matches)
      for (const raw of matches) {
        const n = Number(raw.replace(/,/g, ""));
        if (Number.isFinite(n)) out.add(Math.round(n * 100) / 100);
      }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 200)) collectNumbers(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (/json|content|raw/i.test(key)) continue;
      collectNumbers(item, out, depth + 1);
    }
  }
}

export function allowedNumbersFrom(results: PipToolResult[]): Set<number> {
  const out = new Set<number>();
  for (const result of results) {
    collectNumbers(result.data, out);
    collectNumbers(result.summary, out);
  }
  for (const n of [...out]) {
    out.add(Math.round(n * 100 * 100) / 100);
    out.add(Math.round((n / 100) * 100) / 100);
  }
  return out;
}

function closeEnough(n: number, allowed: Set<number>, slack = 0): boolean {
  if (allowed.has(n)) return true;
  for (const candidate of allowed) {
    if (Math.abs(n) <= 0.01 && Math.abs(candidate) <= 0.01) return true;
    if (Math.abs(n - candidate) <= slack) return true;
    if (Math.abs(candidate) > 0 && Math.abs(n - candidate) / Math.abs(candidate) <= 0.005)
      return true;
  }
  return false;
}

export interface Verification {
  ok: boolean;
  unsupported: number[];
}

export function verifyNumbers(text: string, results: PipToolResult[]): Verification {
  const allowed = allowedNumbersFrom(results);
  const unsupported: number[] = [];
  for (const match of text.matchAll(AMOUNT_RE)) {
    // A sentence-ending dot is not a decimal point: "9,876.54." is 9876.54.
    let raw = match[1]?.replace(/,/g, "").replace(/\.+$/, "");
    if (!raw) continue;
    // "כ-1.2" and "ב-500" join a Hebrew prefix with a hyphen; that hyphen is not a minus sign.
    if (raw.startsWith("-") && /[\u0590-\u05FF]$/.test(text.slice(0, match.index)))
      raw = raw.slice(1);
    if (/^\d{4}-\d{2}(-\d{2})?$/.test(match[0].trim())) continue;
    if (/^\d{1,2}:\d{2}$/.test(match[0].trim())) continue;
    const base = Number(raw);
    if (!Number.isFinite(base)) continue;
    const unit = match[2] ? (MILLION_RE.test(match[2]) ? 1_000_000 : 1_000) : 1;
    const n = base * unit;
    // A bare 1..31 is a day and 1900..2100 a year; with a currency sign, % or "אלף" it is an amount.
    const bare = unit === 1 && !match[0].includes("%") && !CURRENCY_RE.test(match[0]);
    if (bare && Number.isInteger(n) && n >= 1900 && n <= 2100) continue;
    if (bare && Number.isInteger(n) && Math.abs(n) >= 1 && Math.abs(n) <= 31) continue;
    // "1.2 מיליון" is rounded to its last stated digit, so allow half of that digit either way.
    const decimals = raw.split(".")[1]?.length ?? 0;
    const slack = unit === 1 ? 0 : (unit * 10 ** -decimals) / 2;
    if (!closeEnough(Math.round(n * 100) / 100, allowed, slack)) unsupported.push(n);
  }
  return { ok: unsupported.length === 0, unsupported: unsupported.slice(0, 10) };
}
