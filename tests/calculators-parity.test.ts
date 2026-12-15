import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CALCULATORS } from "@/lib/calculators/registry";
import {
  CALCULATOR_SLUGS,
  computeCalculator,
  getCalculator,
  listCalculators,
} from "@/lib/calculators/public";

const ROOT = process.cwd();
const CORE = path.join(ROOT, "website", "assets", "calculators", "core.js");

type PublicCore = {
  listCalculators: () => { slug: string }[];
  computeCalculator: (slug: string, inputs: Record<string, number>) => unknown;
};

function loadPublicCore(): PublicCore {
  const modules = new Map<string, { deps: string[]; factory: (...args: unknown[]) => void }>();
  const define = (name: string, deps: string[], factory: (...args: unknown[]) => void) =>
    modules.set(name, { deps, factory });
  new Function("define", fs.readFileSync(CORE, "utf8"))(define);
  const cache = new Map<string, { exports: Record<string, unknown> }>();
  const requireModule = (name: string): Record<string, unknown> => {
    const cached = cache.get(name);
    if (cached) return cached.exports;
    const entry = modules.get(name);
    if (!entry) throw new Error(`missing calculator module ${name}`);
    const exports: Record<string, unknown> = {};
    cache.set(name, { exports });
    entry.factory(
      ...entry.deps.map((dep) =>
        dep === "require" ? requireModule : dep === "exports" ? exports : requireModule(dep),
      ),
    );
    return exports;
  };
  return requireModule("src/lib/calculators/public") as unknown as PublicCore;
}

describe("calculator app and public site parity", () => {
  const core = loadPublicCore();

  it("the compiled public core exposes the same catalogue as the app", () => {
    expect(core.listCalculators().map((entry) => entry.slug)).toEqual(
      CALCULATORS.map((entry) => entry.slug),
    );
    expect(listCalculators().map((entry) => entry.slug)).toEqual([...CALCULATOR_SLUGS]);
    expect(getCalculator("loan")?.slug).toBe("loan");
    expect(getCalculator("missing")).toBeNull();
    expect(computeCalculator("loan", { amount: 12_000, rate: 0, years: 1 })).toMatchObject({
      primary: { key: "monthly", value: 1_000 },
    });
  });

  for (const calculator of CALCULATORS) {
    it(`${calculator.slug}: the public page uses the same fixture result as the app`, () => {
      const fixture = JSON.parse(
        fs.readFileSync(
          path.join(ROOT, "tests", "fixtures", "calculators", `${calculator.slug}.json`),
          "utf8",
        ),
      ) as { input: Record<string, number>; expected: unknown };
      const app = calculator.compute(fixture.input);
      const site = core.computeCalculator(calculator.slug, fixture.input);
      expect(app).toEqual(fixture.expected);
      expect(site).toEqual(fixture.expected);
      const page = fs.readFileSync(
        path.join(ROOT, "website", "calculators", `${calculator.slug}.html`),
        "utf8",
      );
      expect(page).toContain(`data-calculator="${calculator.slug}"`);
      expect(page).toContain('id="calc-result"');
    });
  }
});
