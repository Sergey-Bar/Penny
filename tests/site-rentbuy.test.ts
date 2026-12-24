import { describe, expect, it } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";

const loadSiteCore = async () =>
  (await import(
    pathToFileURL(path.join(process.cwd(), "website", "assets", "calc-core.js")).href
  )) as {
    compute: (
      id: string,
      inputs: Record<string, number>,
      locale?: string,
    ) => { rows: Record<string, number> };
  };

describe("site rent-buy calculator", () => {
  it("compounds the monthly rent-vs-buy gap at the alternative return", async () => {
    const core = await loadSiteCore();
    const base = {
      price: 2_500_000,
      down: 750_000,
      rate: 4.8,
      years: 25,
      rent: 7_000,
      appreciation: 3,
      invest: 5,
      horizon: 15,
    };
    const invested = core.compute("rentBuy", base).rows;
    const noReturn = core.compute("rentBuy", { ...base, invest: 0 }).rows;
    expect(invested.rent).toBeGreaterThan(noReturn.rent);
    expect(invested.rent).toBeGreaterThan(2_479_137);
  });
});
