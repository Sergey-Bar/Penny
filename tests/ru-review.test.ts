import { describe, expect, it } from "vitest";
import en from "../src/i18n/messages/en.json";
import ru from "../src/i18n/messages/ru.json";

function leaves(o: unknown, prefix = ""): [string, string][] {
  if (o === null || typeof o !== "object") return [[prefix, String(o)]];
  return Object.entries(o as Record<string, unknown>).flatMap(([key, value]) =>
    leaves(value, prefix ? `${prefix}.${key}` : key),
  );
}

function placeholders(text: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (text[i] === "}" && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        const name = text.slice(start, i).split(",")[0]?.trim();
        if (name) names.add(name);
        start = -1;
      }
    }
  }
  return [...names].sort();
}

const enLeaves = new Map(leaves(en));
const ruLeaves = leaves(ru);
const lenient = /^(Penny|Pip|Telegram|PIN|Enter|Esc|Ctrl|API|AI|CSV|PDF|ILS|USD|EUR|₪|\$|€)$/;

/** Brand, product and protocol names, which stay in Latin letters. */
const NAMES =
  /^banks\.\w+\.name$|placeholder$|^settings\.ai\.provider\w+Title$|^setup\.ai(?:Provider\w+Title|Summary\w+)$|^settings\.aggregators\.authKinds\.|^markets\.symbols\.|(?:Gemel|Pensia|Bituach)Net$|^equityAlternatives\.|^v3Devices\.platforms\.|^activityPanel\.ollamaLabel$|^settings\.appearance\.(?:languageEnglish|boopRepo)$|^banks\.beinleumi\.blurb$|^categoryDescriptions\.Streaming$|^settings\.privacy\.lanDockerCommand$|^settings\.financy\.title$|^settings\.emailIngest\.secure$/;

describe("reviewed Russian subset", () => {
  it("has only keys that exist in English", () => {
    for (const [key] of ruLeaves) expect(enLeaves.has(key)).toBe(true);
  });

  it("keeps the same placeholders as English on every key", () => {
    const mismatches = ruLeaves
      .map(([key, value]) => {
        const enValue = enLeaves.get(key) ?? "";
        const expected = placeholders(enValue);
        const actual = placeholders(value);
        return JSON.stringify(expected) === JSON.stringify(actual)
          ? null
          : { key, expected, actual };
      })
      .filter(Boolean);
    expect(mismatches).toEqual([]);
  });

  it("uses Russian text, not an untranslated English string", () => {
    const untranslated = ruLeaves
      .filter(([key, value]) => {
        if (NAMES.test(key)) return false;
        const words = value
          // Plural and select keywords are syntax; only what they show the reader counts.
          .replace(/\{\w+,\s*(?:plural|select),|(?:one|few|many|other|yes|=\d+)\s*(?=\{)/g, " ")
          .replace(/\{\w+\}/g, " ")
          .replace(/[^\p{L}\s]/gu, " ")
          .split(/\s+/)
          .filter((word) => word.length > 2);
        if (words.length === 0) return false;
        const cyrillic = words.filter((word) => /\p{Script=Cyrillic}/u.test(word)).length;
        const latin = words.filter((word) => /^[A-Za-z]+$/.test(word) && !lenient.test(word));
        return latin.length > 0 && cyrillic === 0;
      })
      .map(([key]) => key);
    expect(untranslated).toEqual([]);
  });

  it("has no empty values, double spaces or raw keys", () => {
    for (const [key, value] of ruLeaves) {
      expect(value.trim(), key).not.toBe("");
      expect(value, key).not.toMatch(/\s{3,}/);
      expect(value, key).not.toBe(key);
    }
  });

  it("uses the Russian plural forms for the lock countdown", () => {
    expect(ru.lock.wrong).toContain("one {# секунду}");
    expect(ru.lock.wrong).toContain("few {# секунды}");
    expect(ru.lock.wrong).toContain("many {# секунд}");
    expect(ru.lock.wait).toContain("Повторите через");
  });

  it("covers every high-traffic namespace", () => {
    for (const namespace of [
      "nav",
      "navGroups",
      "shell",
      "today",
      "common",
      "settings",
      "lock",
      "access",
      "dataState",
      "palette",
      "errors",
    ]) {
      expect(ru, namespace).toHaveProperty(namespace);
    }
    expect(ruLeaves.length).toBeGreaterThanOrEqual(200);
    expect(ruLeaves.length).toBeLessThanOrEqual(enLeaves.size);
  });
});
