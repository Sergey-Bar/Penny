import { describe, it, expect } from "vitest";
import { BANK_PROVIDERS } from "@/lib/types";
import {
  CONNECTABLE_SOURCES,
  FILE_SOURCES,
  SOURCES,
  sourceById,
  sourcesByGroup,
} from "@/lib/sources";
import manifest from "./fixtures/import-corpus/cases.json";

describe("source registry (IN-01)", () => {
  it("lists every bank/card provider exactly once with its detailed row", () => {
    const ids = SOURCES.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const provider of BANK_PROVIDERS) {
      const source = sourceById(provider.id);
      expect(source, provider.id).not.toBeNull();
      expect(source!.bank).toBe(provider);
      expect(source!.name).toBe(provider.name);
      expect(source!.health).toBe("sync-run");
    }
  });

  it("marks the cross-border providers as API sources with a file fallback", () => {
    for (const id of [
      "openBanking",
      "wise",
      "financy",
      "moneytor",
      "riseup",
      "paypal",
      "ibkr",
      "crypto",
    ]) {
      const source = sourceById(id);
      expect(source, id).not.toBeNull();
      expect(source!.group).toBe("international");
      expect(source!.mode).toBe("api");
      expect(source!.fallback).toMatch(/import/i);
    }
  });

  it("covers every import format in the corpus with a fixture", () => {
    const formats = new Set(manifest.cases.map((entry) => entry.format));
    expect(FILE_SOURCES.map((source) => source.format).sort()).toEqual([...formats].sort());
    for (const source of FILE_SOURCES) expect(source.fixture, source.id).toBeTruthy();
    expect(sourcesByGroup("file")).toHaveLength(FILE_SOURCES.length);
  });

  it("gives every source a fallback and a health mode", () => {
    for (const source of SOURCES) {
      expect(source.fallback.length, source.id).toBeGreaterThan(10);
      expect(["sync-run", "import", "none"]).toContain(source.health);
    }
  });

  it("offers enabled connectable sources in bank order, without the open-banking card", () => {
    expect(CONNECTABLE_SOURCES.every((source) => source.enabled && source.bank)).toBe(true);
    expect(CONNECTABLE_SOURCES.some((source) => source.id === "openBanking")).toBe(false);
    expect(CONNECTABLE_SOURCES.length).toBeGreaterThan(10);
  });
});
