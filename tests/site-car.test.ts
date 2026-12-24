import { describe, expect, it } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";

const loadSiteCore = async () =>
  (await import(
    pathToFileURL(path.join(process.cwd(), "website", "assets", "calc-core.js")).href
  )) as {
    compute: (id: string, inputs: Record<string, number>) => { rows: Record<string, number> };
  };

describe("site car calculator", () => {
  it("annualizes cost by fractional ownership years", async () => {
    const core = await loadSiteCore();
    const out = core.compute("car", {
      price: 100_000,
      resale: 50,
      years: 0.5,
      km: 0,
      consumption: 0,
      fuel: 0,
      insurance: 0,
      maintenance: 0,
      license: 0,
    });
    expect(out.rows.total).toBe(50_000);
    expect(out.rows.perYear).toBe(100_000);
  });
});
