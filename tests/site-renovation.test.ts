import { describe, expect, it } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";

const loadSiteCore = async () =>
  (await import(
    pathToFileURL(path.join(process.cwd(), "website", "assets", "calc-core.js")).href
  )) as {
    compute: (id: string, inputs: Record<string, number>) => { rows: Record<string, number> };
  };

describe("site renovation calculator", () => {
  it("uses the same whole-month count for payment and interest", async () => {
    const core = await loadSiteCore();
    const out = core.compute("renovation", {
      base: 100_000,
      buffer: 0,
      savings: 0,
      rate: 0,
      years: 0.1,
    });
    expect(out.rows.monthly).toBe(100_000);
    expect(out.rows.interest).toBe(0);
  });
});
