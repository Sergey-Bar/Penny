import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CALCULATOR_TOOL_SLUGS } from "@/app/calculators/calculator-tools";

const APP = path.join(process.cwd(), "src", "app");
const read = (relative: string) => fs.readFileSync(path.join(APP, relative), "utf8");

/** Old calculator URLs that must keep working through the shared [slug] view. */
const GENERIC_SHIMS = ["annuity", "lossOffset", "severance"];

const TOOL_COMPONENTS: Record<string, string> = {
  "bank-fees": "BankFeesAudit",
  "clearing-house": "ClearingHouseGuide",
  "credit-points": "CreditPointsChecker",
  debt: "DebtCalculator",
  deposits: "DepositOptimizer",
  growth: "GrowthCalculator",
  "lost-money": "LostMoneyChecklist",
  mortgage: "MortgageCalculator",
  renovation: "RenovationCalculator",
  rights: "RightsChecker",
  track: "TrackHelper",
};

describe("product routes: subscriptions", () => {
  it("redirects the old subscriptions page to recurring", () => {
    const source = read("subscriptions/page.tsx");
    expect(source).toMatch(/import \{ redirect \} from "next\/navigation"/);
    expect(source).toMatch(/redirect\("\/recurring"\)/);
    // The redirect page must not keep a second copy of the recurring view.
    expect(source).not.toContain("InsightsView");
  });
});

describe("product routes: budget goals", () => {
  it("links the budget page to the otherwise orphaned goals page", () => {
    expect(read("budget/page.tsx")).toContain('href="/budget/goals"');
    expect(fs.existsSync(path.join(APP, "budget", "goals", "page.tsx"))).toBe(true);
  });
});

describe("product routes: calculators", () => {
  it("keeps a static shim for every calculator that used to have its own folder", () => {
    for (const slug of CALCULATOR_TOOL_SLUGS) {
      const source = read(`calculators/${slug}/page.tsx`);
      expect(source, slug).toContain('from "../[slug]/page"');
      expect(source, slug).toContain(`slug: "${slug}"`);
    }
  });

  it("keeps the older generic calculator shims working", () => {
    for (const slug of GENERIC_SHIMS) {
      expect(read(`calculators/${slug}/page.tsx`), slug).toContain('from "../[slug]/page"');
    }
  });

  it("dispatches every specialized calculator from the single [slug] route", () => {
    const source = read("calculators/[slug]/page.tsx");
    expect(source).toContain("isCalculatorToolSlug");
    expect(source).toContain("CALC_SLUGS.includes");
    for (const [slug, component] of Object.entries(TOOL_COMPONENTS)) {
      expect(source, slug).toContain(`case "${slug}"`);
      expect(source, slug).toContain(`<${component} />`);
    }
  });

  it("rejects unknown slugs instead of rendering a blank calculator", () => {
    expect(read("calculators/[slug]/page.tsx")).toMatch(/notFound\(\)/);
  });
});
