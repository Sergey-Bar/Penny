import { describe, expect, it } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { depositPlan } from "@/lib/tax-benefits";

const loadSiteCore = async () =>
  (await import(
    pathToFileURL(path.join(process.cwd(), "website", "assets", "calc-core.js")).href
  )) as {
    compute: (
      id: string,
      inputs: Record<string, number>,
    ) => { rows: Record<string, number> };
  };

describe("site deposits calculator", () => {
  it("includes the study-fund benefit and combined ceiling like the app", async () => {
    const core = await loadSiteCore();
    const input = { salary: 20_000, pension: 1200, study: 500 };
    const app = depositPlan({
      selfEmployed: false,
      monthlyIncome: input.salary,
      pensionMonthly: input.pension,
      studyMonthly: input.study,
    });
    const site = core.compute("deposits", input).rows;
    expect(site.benefit).toBeCloseTo(app.pension.benefit + app.study.benefit, 6);
    expect(site.ceiling).toBeCloseTo(app.pension.max + app.study.max, 6);

    const withStudy = core.compute("deposits", input).rows.benefit;
    const withoutStudy = core.compute("deposits", { ...input, study: 0 }).rows.benefit;
    expect(withStudy).toBeGreaterThan(withoutStudy);
  });
});
