import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CALCULATORS, defaultInputs } from "@/lib/calculators/registry";
import type { CalculatorOutput } from "@/lib/calculators/types";

const FIXTURES = path.join(process.cwd(), "tests", "fixtures", "calculators");

function fixture(slug: string): {
  id: string;
  input: Record<string, number>;
  expected: CalculatorOutput;
} {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, `${slug}.json`), "utf8"));
}

describe("calculator golden fixtures", () => {
  for (const calculator of CALCULATORS) {
    it(`${calculator.slug} matches its golden fixture`, () => {
      const saved = fixture(calculator.slug);
      expect(saved.id).toBe(calculator.id);
      expect(saved.input).toEqual(defaultInputs(calculator));
      expect(calculator.compute(saved.input)).toEqual(saved.expected);
    });
  }

  it("every registry id has a source and an as-of date", () => {
    for (const calculator of CALCULATORS) {
      expect(calculator.sources.length, calculator.slug).toBeGreaterThan(0);
      expect(calculator.asOf, calculator.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(calculator.assumptions.length, calculator.slug).toBeGreaterThan(0);
    }
  });

  it("handles zero and negative boundaries without throwing", () => {
    for (const calculator of CALCULATORS) {
      for (const input of [
        Object.fromEntries(calculator.fields.map((field) => [field.id, 0])),
        Object.fromEntries(calculator.fields.map((field) => [field.id, -1])),
      ]) {
        expect(() => calculator.compute(input), calculator.slug).not.toThrow();
      }
    }
  });
});
