import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COPY, shortDate } from "@/lib/benefits/display";

type Messages = Record<string, unknown>;

const en = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/i18n/messages/en.json"), "utf8"),
) as Messages;
const he = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/i18n/messages/he.json"), "utf8"),
) as Messages;
const ru = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/i18n/messages/ru.json"), "utf8"),
) as Messages;

function keys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>)
    .flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key))
    .sort();
}

function at(messages: Messages, dotted: string): unknown {
  return dotted.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[key];
  }, messages);
}

describe("benefits translations", () => {
  it("formats offer check dates in UTC and uses policy wording in French", () => {
    expect(shortDate("2026-12-22", "en")).toContain("22");
    expect(shortDate("2026-12-22", "en")).toContain("2026");
    expect(COPY.fr.evidencePolicies).toContain("Polices");
  });

  it("has the same keys in Hebrew and English", () => {
    expect(keys(at(he, "benefits"))).toEqual(keys(at(en, "benefits")));
    expect(at(he, "nav.benefits")).toBeTruthy();
    expect(at(en, "nav.benefits")).toBeTruthy();
    expect(at(he, "navGroups.groups.benefits")).toBeTruthy();
    expect(at(en, "navGroups.groups.benefits")).toBeTruthy();
    expect(at(he, "navGroups.pages.benefits")).toBeTruthy();
    expect(at(en, "navGroups.pages.benefits")).toBeTruthy();
  });

  it("has the featured offer strings in all three languages", () => {
    for (const key of ["featuredTitle", "copied", "openOffer", "opensInNewTab"]) {
      expect(at(he, `benefits.${key}`), `he ${key}`).toBeTruthy();
      expect(at(en, `benefits.${key}`), `en ${key}`).toBeTruthy();
      expect(at(ru, `benefits.${key}`), `ru ${key}`).toBeTruthy();
    }
  });

  it("has the suggestion and settings keys used by the components", () => {
    for (const key of [
      "suggestions.commissions",
      "suggestions.seeBenefits",
      "suggestions.checkOptions",
      "settings.general.benefitsTitle",
      "settings.general.benefitsDescription",
      "settings.general.benefitsPersonalized",
      "settings.general.benefitsPersonalizedHint",
    ]) {
      expect(at(he, key), key).toBeTruthy();
      expect(at(en, key), key).toBeTruthy();
    }
  });
});
