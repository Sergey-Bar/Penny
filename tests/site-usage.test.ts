import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (file: string) => readFileSync(file, "utf8");
const summary = JSON.parse(read("website/assets/usage.json")) as Record<string, unknown>;
const homepages = [
  { file: "website/index.html", locale: "he-IL", early: "אין נתונים עדיין" },
  { file: "website/en/index.html", locale: "en-US", early: "no data yet" },
] as const;
const KEYS = ["schema", "households30d", "households7d", "installsTotal", "generatedAt"];
const METRICS = ["households30d", "households7d", "installsTotal"] as const;

const shown = (value: unknown, locale: string, early: string) =>
  value == null ? early : new Intl.NumberFormat(locale).format(value as number);

describe("usage summary snapshot", () => {
  it("has exactly the documented keys and valid values", () => {
    expect(Object.keys(summary).sort()).toEqual([...KEYS].sort());
    expect(summary.schema).toBe(1);
    for (const key of METRICS) {
      const value = summary[key];
      expect(value === null || (Number.isSafeInteger(value) && (value as number) >= 0)).toBe(true);
    }
    expect(typeof summary.generatedAt).toBe("string");
    expect(Number.isFinite(Date.parse(summary.generatedAt as string))).toBe(true);
  });

  it("is baked into both homepages with the localized text", () => {
    for (const { file, locale, early } of homepages) {
      const html = read(file);
      for (const key of METRICS) {
        const match = new RegExp(`data-usage="${key}"[^>]*>([^<]*)<`).exec(html);
        expect(match, `${file} has [data-usage="${key}"]`).not.toBeNull();
        expect(match![1].trim()).toBe(shown(summary[key], locale, early));
      }
      const asOf = new RegExp('data-usage-asof[^>]*datetime="([^"]*)"[^>]*>([^<]*)<').exec(html);
      expect(asOf, `${file} has [data-usage-asof]`).not.toBeNull();
      const day = String(summary.generatedAt).slice(0, 10);
      expect(asOf![1]).toBe(day);
      expect(asOf![2].trim()).toBe(day);
    }
  });

  it("ships a downloads snapshot on both homepages", () => {
    for (const { file } of homepages) expect(read(file)).toMatch(/data-gh="downloads">\d+</);
  });
});

describe("usage snapshot workflow", () => {
  const workflow = read(".github/workflows/usage-snapshot.yml");
  const docs = read(".github/workflows/docs.yml");

  it("reads the collector URL from the repository variable and skips forks", () => {
    expect(workflow).toContain("PENNY_USAGE_SUMMARY_URL");
    expect(workflow).toContain("vars.PENNY_USAGE_SUMMARY_URL");
  });

  it("uses the same build commands as the docs workflow", () => {
    for (const command of [
      "npm ci --ignore-scripts",
      "npm run metrics:usage",
      "npm run site:build",
      "python3 scripts/site/build-offers.py website",
    ]) {
      expect(workflow).toContain(command);
      if (command !== "npm run metrics:usage") expect(docs).toContain(command);
    }
  });

  it("has a PR fallback instead of pushing a partial build", () => {
    expect(workflow).toContain("gh pr create");
    expect(workflow).toContain("usage-snapshot");
  });
});

describe("validateUsageSummary", () => {
  it("accepts the public shape and rejects anything else", async () => {
    const { validateUsageSummary } = await import("../scripts/metrics/fetch-usage.mjs");
    const good = {
      schema: 1,
      households30d: 120,
      households7d: null,
      installsTotal: 260,
      generatedAt: "2026-12-15T00:00:00Z",
    };
    expect(validateUsageSummary(good).ok).toBe(true);
    expect(validateUsageSummary({ ...good, schema: 2 }).ok).toBe(false);
    expect(validateUsageSummary({ ...good, extra: 1 }).ok).toBe(false);
    expect(validateUsageSummary({ ...good, households30d: -5 }).ok).toBe(false);
    expect(validateUsageSummary({ ...good, households30d: 5.5 }).ok).toBe(false);
    expect(validateUsageSummary({ ...good, generatedAt: "not a date" }).ok).toBe(false);
    expect(validateUsageSummary(null).ok).toBe(false);
    expect(validateUsageSummary([]).ok).toBe(false);
  });
});
