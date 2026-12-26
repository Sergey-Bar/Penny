import { describe, expect, it } from "vitest";
import { createTaxDividend, createTaxLot, sellTaxLots, type SqlClient } from "@penny/db";

const client = {} as unknown as SqlClient;

describe("v3 tax strict numeric validation", () => {
  it("rejects booleans and blank values in tax lots", async () => {
    for (const quantity of [true, false, null, "", "  "]) {
      expect(
        await createTaxLot(client, "1", {
          name: "Fund",
          acquiredAt: "2026-01-01",
          quantity: quantity as unknown as number,
          costIls: 100,
        }),
      ).toBeNull();
    }
    expect(
      await createTaxLot(client, "1", {
        name: "Fund",
        acquiredAt: "2026-01-01",
        quantity: 1,
        costIls: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createTaxLot(client, "1", {
        name: "Fund",
        acquiredAt: "2026-01-01",
        quantity: 1,
        costIls: 100,
        feesIls: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createTaxLot(client, "1", {
        name: "Fund",
        acquiredAt: "2026-01-01",
        quantity: 1,
        costIls: 100,
        cpiFactor: true as unknown as number,
      }),
    ).toBeNull();
  });

  it("rejects booleans and blank values in dividends and sales", async () => {
    expect(
      await createTaxDividend(client, "1", {
        name: "Fund",
        paidAt: "2026-01-01",
        grossIls: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await createTaxDividend(client, "1", {
        name: "Fund",
        paidAt: "2026-01-01",
        grossIls: 100,
        taxWithheldIls: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await sellTaxLots(client, "1", {
        name: "Fund",
        soldAt: "2026-01-01",
        quantity: true as unknown as number,
        proceedsIls: 100,
      }),
    ).toBeNull();
    expect(
      await sellTaxLots(client, "1", {
        name: "Fund",
        soldAt: "2026-01-01",
        quantity: 1,
        proceedsIls: "  " as unknown as number,
      }),
    ).toBeNull();
    expect(
      await sellTaxLots(client, "1", {
        name: "Fund",
        soldAt: "2026-01-01",
        quantity: 1,
        proceedsIls: 100,
        withholdingPct: true as unknown as number,
      }),
    ).toBeNull();
  });
});
