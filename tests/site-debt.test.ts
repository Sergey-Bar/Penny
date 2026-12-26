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
    ) => { rows: Record<string, number | string | null> };
  };

describe("site debt payoff calculator", () => {
  it("returns never when the budget is below the sum of minimum payments", async () => {
    const core = await loadSiteCore();
    const out = core.compute("debt", {
      balance1: 10_000,
      rate1: 12,
      min1: 200,
      balance2: 20_000,
      rate2: 8,
      min2: 300,
      budget: 400,
    });
    expect(out.rows.months).toBeNull();
    expect(out.rows.interest).toBeNull();
  });

  it("works when the budget covers the minimum payments", async () => {
    const core = await loadSiteCore();
    const out = core.compute("debt", {
      balance1: 10_000,
      rate1: 12,
      min1: 200,
      balance2: 20_000,
      rate2: 8,
      min2: 300,
      budget: 500,
    });
    expect(typeof out.rows.months).toBe("number");
  });
});
