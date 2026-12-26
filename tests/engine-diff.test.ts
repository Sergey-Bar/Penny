import { describe, expect, it } from "vitest";
import {
  BANK_PROVIDER_IDS,
  defaultEngineFor,
  ENGINES_BY_ID,
  enginesForProvider,
  getEngine,
  prefersFork,
  resolveEngineChoice,
  SCRAPER_ENGINES,
  validateEnginePreference,
} from "@/server/scrapers/engines";
import { selectedScraperEngine } from "@/server/scrapers/select";
import { diffEngineRows, normalizeDryRunRow, summarizeEngineDiff } from "@/server/sync/engine-diff";

describe("scraper engine registry", () => {
  it("lists descriptors with capabilities, credentials, limits, issues, licence and docs", () => {
    expect(SCRAPER_ENGINES.length).toBeGreaterThanOrEqual(6);
    for (const engine of SCRAPER_ENGINES) {
      expect(engine.name.length).toBeGreaterThan(0);
      expect(engine.providerIds.length).toBeGreaterThan(0);
      expect(engine.capabilities.length).toBeGreaterThan(0);
      expect(engine.credentialSchema.length).toBeGreaterThan(0);
      expect(engine.historyLimits.length).toBeGreaterThan(0);
      expect(engine.knownIssues.length).toBeGreaterThan(0);
      expect(engine.sourceLibrary.length).toBeGreaterThan(0);
      expect(engine.licence.length).toBeGreaterThan(0);
      expect(engine.docsUrl).toMatch(/^https?:\/\//);
    }
  });

  it("has a default engine for every local bank and card provider", () => {
    for (const provider of BANK_PROVIDER_IDS) {
      const engines = enginesForProvider(provider);
      expect(engines.length, provider).toBeGreaterThan(0);
      expect(
        engines.some((engine) => engine.id === defaultEngineFor(provider)),
        provider,
      ).toBe(true);
    }
  });

  it("prefers an explicit per-account preference, then the legacy env fallback, then the default", () => {
    expect(
      resolveEngineChoice("isracard", {
        preference: { provider: "isracard", chosenEngine: "accounter-modern-poalim-scraper" },
      }),
    ).toEqual({
      provider: "isracard",
      engine: "accounter-modern-poalim-scraper",
      source: "preference",
    });

    expect(resolveEngineChoice("isracard", { env: { SCRAPER_FORK: "1" } })).toEqual({
      provider: "isracard",
      engine: "sergienko4-israeli-bank-scrapers",
      source: "env_fallback",
    });
    expect(resolveEngineChoice("hapoalim", { env: { SCRAPER_FORK: "1" } })).toEqual({
      provider: "hapoalim",
      engine: "israeli-bank-scrapers",
      source: "default",
    });
    expect(resolveEngineChoice("leumi")).toEqual({
      provider: "leumi",
      engine: "israeli-bank-scrapers",
      source: "default",
    });
  });

  it("ignores a preference for an engine that does not serve the provider", () => {
    expect(
      resolveEngineChoice("leumi", {
        preference: { provider: "leumi", chosenEngine: "sergienko4-israeli-bank-scrapers" },
      }).source,
    ).toBe("default");
  });

  it("validates provider and engine compatibility", () => {
    expect(
      validateEnginePreference({
        provider: "isracard",
        chosenEngine: "sergienko4-israeli-bank-scrapers",
      }),
    ).toEqual([]);
    expect(
      validateEnginePreference({
        provider: "leumi",
        chosenEngine: "sergienko4-israeli-bank-scrapers",
      }),
    ).toHaveLength(1);
    expect(
      validateEnginePreference({ provider: "unknown", chosenEngine: "israeli-bank-scrapers" }),
    ).toHaveLength(1);
    expect(
      validateEnginePreference({
        provider: "isracard",
        chosenEngine: "israeli-bank-scrapers",
        fallbackOrder: ["not-an-engine"],
      }),
    ).toHaveLength(1);
    expect(ENGINES_BY_ID.get("israeli-bank-scrapers")?.id).toBe("israeli-bank-scrapers");
    expect(getEngine("not-an-engine")).toBeUndefined();
    expect(prefersFork("isracard")).toBe(true);
    expect(selectedScraperEngine("isracard", { env: {} }).engine).toBe("israeli-bank-scrapers");
  });
});

describe("engine dry-run diff", () => {
  const existing = [
    {
      identifier: "tx-1",
      accountNumber: "acc-1",
      date: "2026-12-01",
      chargedAmount: -100,
      description: "Shop",
    },
    {
      identifier: "tx-2",
      accountNumber: "acc-1",
      date: "2026-12-03",
      chargedAmount: -50,
      description: "Cafe",
    },
  ];

  it("reports a clean switch when identifiers and fields match", () => {
    expect(
      normalizeDryRunRow({ identifier: "tx-1", date: "2026-12-01", amount: -5 }, 0)?.identifier,
    ).toBe("tx-1");
    expect(normalizeDryRunRow({ date: "not-a-date" }, 0)).toBeNull();
    const diff = diffEngineRows(existing, existing);
    expect(diff).toMatchObject({
      identifierMatches: 2,
      facetMatches: 0,
      clean: true,
      matchRate: 1,
    });
    expect(diff.newRows).toEqual([]);
    expect(diff.changedRows).toEqual([]);
    expect(summarizeEngineDiff(diff).message).toContain("no changed rows");
  });

  it("matches by facets and flags likely duplicates when the libraries hash differently", () => {
    const candidate = [
      {
        identifier: "other-hash-1",
        accountNumber: "acc-1",
        date: "2026-12-02",
        chargedAmount: -100,
        description: "Shop",
      },
    ];
    const diff = diffEngineRows(existing, candidate);
    expect(diff.identifierMatches).toBe(0);
    expect(diff.facetMatches).toBe(1);
    expect(diff.likelyDuplicates).toHaveLength(1);
    expect(diff.clean).toBe(false);
    expect(summarizeEngineDiff(diff).message).toContain("likely duplicate");
  });

  it("reports new rows, changed descriptions and respects the tolerance window", () => {
    const candidate = [
      {
        identifier: "tx-1",
        accountNumber: "acc-1",
        date: "2026-12-01",
        chargedAmount: -100,
        description: "Shop renamed",
      },
      {
        identifier: "tx-new",
        accountNumber: "acc-1",
        date: "2026-12-10",
        chargedAmount: -20,
        description: "New",
      },
      {
        identifier: "tx-far",
        accountNumber: "acc-1",
        date: "2026-12-10",
        chargedAmount: -50,
        description: "Far",
      },
    ];
    const diff = diffEngineRows(existing, candidate, { toleranceDays: 2 });
    expect(diff.changedRows).toHaveLength(1);
    expect(diff.changedRows[0].differences).toContain("description");
    expect(diff.newRows).toHaveLength(2);
    expect(diff.window).toEqual({ from: "2026-12-01", to: "2026-12-10" });
    const tight = diffEngineRows(existing, candidate, { toleranceDays: 0 });
    expect(tight.newRows).toHaveLength(2);
  });

  it("ignores invalid dates and pending status does not create false id matches", () => {
    const diff = diffEngineRows(
      [{ identifier: "tx-1", accountNumber: "acc-1", date: "2026-02-30", chargedAmount: -1 }],
      [
        {
          identifier: "tx-1",
          accountNumber: "acc-1",
          date: "2026-12-01",
          chargedAmount: -1,
          status: "pending",
        },
      ],
    );
    expect(diff.primaryCount).toBe(0);
    expect(diff.newRows).toHaveLength(1);
    expect(diff.newRows[0].pending).toBe(true);
  });
});
