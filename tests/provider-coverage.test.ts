import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { BANK_PROVIDERS } from "@/lib/types";
import { appPreset, readAppCsv } from "@/lib/import/app-presets";

const root = path.join(process.cwd(), "docs", "connections.md");
const fixture = (name: string) => path.join(process.cwd(), "tests", "fixtures", name);

describe("bank and card coverage (C2.1)", () => {
  it("every provider is complete and labelled", () => {
    expect(BANK_PROVIDERS.length).toBeGreaterThanOrEqual(18);
    const ids = new Set<string>();
    for (const provider of BANK_PROVIDERS) {
      expect(provider.id, provider.name).toMatch(/^[a-zA-Z]+$/);
      expect(ids.has(provider.id), provider.id).toBe(false);
      ids.add(provider.id);
      expect(provider.name).toBeTruthy();
      expect(
        provider.kind === "bank" || provider.kind === "card" || provider.kind === "other",
      ).toBe(true);
      expect(provider.domain).toBeTruthy();
      expect(Array.isArray(provider.credentialFields)).toBe(true);
      expect(typeof provider.beta).toBe("boolean");
    }
    expect(BANK_PROVIDERS.filter((provider) => provider.beta).length).toBeGreaterThanOrEqual(15);
  });

  it("the docs state the beta rule and the betas have a badge", () => {
    const docs = fs.readFileSync(root, "utf8");
    expect(docs).toContain("All 18 browser scrapers");
    expect(docs).toContain("Beta exit");
    const badge = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "settings", "section-shell.tsx"),
      "utf8",
    );
    expect(badge).toContain("BetaBadge");
  });

  it("the synthetic fixtures parse, so a scraper change can be fixed without a real account", () => {
    const csv = fs.readFileSync(fixture("synthetic-israeli-bank.csv"), "utf8");
    const parsedCsv = readAppCsv(csv, appPreset("israeli-template")!);
    expect(parsedCsv.rows.length).toBeGreaterThan(0);
    expect(parsedCsv.rows.every((row) => row.date && Number.isFinite(row.amount))).toBe(true);
    const ofx = fs.readFileSync(fixture("synthetic-statement.ofx"), "utf8");
    expect(ofx).toContain("<STMTTRN>");
    expect(ofx).toMatch(/<TRNAMT>[-\d.]+/);
  });
});
