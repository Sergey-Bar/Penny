import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { computeCalculator } from "@/lib/calculators/registry";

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

const fixture = (slug: string) =>
  (
    JSON.parse(
      readFileSync(
        path.join(process.cwd(), "tests", "fixtures", "calculators", `${slug}.json`),
        "utf8",
      ),
    ) as { input: Record<string, number> }
  ).input;

describe("site hub parity with app calculators", () => {
  it("credit uses amortization interest instead of payment*months - balance", async () => {
    const core = await loadSiteCore();
    const input = fixture("credit");
    const app = computeCalculator("credit", input)!;
    const site = core.compute("credit", input);
    const appInterest = (app.rows.find((row) => row.key === "interest") as { value: number }).value;
    expect(site.rows.interest).toBeCloseTo(appInterest, 6);

    const zero = core.compute("credit", { balance: 100, rate: 0, payment: 30 });
    expect(zero.rows).toEqual({ months: 4, interest: 0 });
  });

  it("fees uses the same fee-on-balance compounding as the app", async () => {
    const core = await loadSiteCore();
    const input = fixture("fees");
    const app = computeCalculator("fees", input)!;
    const site = core.compute("fees", input);
    const appRow = (key: string) =>
      (app.rows.find((row) => row.key === key) as { value: number }).value;
    expect(site.rows.withFees).toBeCloseTo(appRow("withFees"), 4);
    expect(site.rows.withoutFees).toBeCloseTo(appRow("noFees"), 4);
    expect(site.rows.cost).toBeCloseTo((app.primary as { value: number }).value, 4);
  });
});
