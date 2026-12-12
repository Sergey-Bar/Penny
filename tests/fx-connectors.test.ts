import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeCharge } from "@/lib/fx-convert";

const CONNECTORS = [
  "src/server/ibkr/sync.ts",
  "src/server/moneytor/sync.ts",
  "src/server/open-banking/client.ts",
  "src/server/paypal/sync.ts",
];

const rates = { USD: [{ date: "2026-05-01", close: 3.5 }] };

describe("FX normalization per connector", () => {
  for (const file of CONNECTORS) {
    it(`${file} routes charges through normalizeCharge`, () => {
      const source = fs.readFileSync(path.resolve(file), "utf8");
      expect(source).toMatch(/normalizeCharge\(/);
      expect(source, "a connector must not invent a rate or a zero amount").not.toMatch(
        /chargedAmount\s*=\s*[^;]*\*\s*\d/,
      );
    });
  }

  it("keeps the foreign amount and flags a missing rate", () => {
    expect(normalizeCharge(-100, "EUR", rates, "2026-05-02")).toMatchObject({
      chargedAmount: -100,
      chargedCurrency: "EUR",
      missingRate: true,
    });
  });

  it("uses one ILS charge when a rate exists", () => {
    expect(normalizeCharge(-100, "usd", rates, "2026-05-02")).toMatchObject({
      chargedAmount: -350,
      chargedCurrency: "ILS",
      missingRate: false,
    });
  });
});
