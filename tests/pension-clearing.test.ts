import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SqlClient } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { importPensionReport } from "@/server/pension/report";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  clearingDuplicates,
  clearingIdentity,
  clearingKind,
  clearingSummary,
  maskPolicyNumber,
  parseClearingHouseCsv,
  parseClearingHouseJson,
  splitCsvLine,
} from "@/lib/pension-clearing";

const CSV = [
  "מספר פוליסה,ספק,סוג,יתרה,דמי הפקדה,דמי ניהול,מסלולים,תאריך,שם מוצר",
  '00123,מגדל,קרן פנסיה,"120,000.50",1.5,0.15,"כללי;מניות",2026-06-30,פנסיה מקיפה',
  "00999,הראל,קרן השתלמות,30000,1,0.1,כללי,2026-06-30,השתלמות",
].join("\n");

describe("clearing house parser", () => {
  it("reads Hebrew headers, quoted cells and comma thousands", () => {
    const report = parseClearingHouseCsv(CSV);
    if (typeof report === "string") throw new Error(report);
    expect(report.products).toHaveLength(2);
    expect(report.products[0]).toMatchObject({
      type: "pension",
      clearingKind: "pension",
      provider: "מגדל",
      policyNumber: "00123",
      balance: 120000.5,
      feeDeposit: 1.5,
      feeBalance: 0.15,
      name: "פנסיה מקיפה",
    });
    expect(report.products[0].tracks.map((track) => track.name)).toEqual(["כללי", "מניות"]);
    expect(report.products[1]).toMatchObject({
      type: "keren_hishtalmut",
      clearingKind: "study_fund",
      balance: 30000,
    });
    expect(report.asOf).toBe("2026-06-30");
    expect(report.totalSavings).toBe(150000.5);
    expect(report.summary).toMatchObject({ clearingHouse: true, year: 2026 });
  });

  it("rejects non-object JSON rows instead of throwing", () => {
    expect(parseClearingHouseJson([null])).toContain("every product");
    expect(parseClearingHouseJson({ products: [null, "x"] })).toContain("every product");
  });

  it("treats whitespace-only JSON numbers as missing, not zero", () => {
    const report = parseClearingHouseJson({
      products: [
        {
          policyNumber: "1",
          provider: "A",
          type: "pension",
          balance: "  ",
          asOf: "2026-06-30",
        },
      ],
    });
    expect(report).toContain("balance");
  });

  it("reads JSON with camelCase keys and maps every clearing kind", () => {
    const report = parseClearingHouseJson({
      member: "Dana",
      source: "Har HaBituach",
      totalSavings: 1000,
      products: [
        {
          policyNumber: "1",
          provider: "A",
          productType: "manager_insurance",
          balance: 400,
          asOf: "2026-06-30",
          name: "Managers policy",
        },
        {
          policy_number: "2",
          provider: "B",
          type: "provident",
          balance: 600,
          as_of: "2026-06-30",
        },
      ],
    } as unknown);
    if (typeof report === "string") throw new Error(report);
    expect(report.member).toBe("Dana");
    expect(report.source).toBe("Har HaBituach");
    expect(report.products.map((product) => product.clearingKind)).toEqual([
      "manager_insurance",
      "provident",
    ]);
    expect(report.products[0].type).toBe("pension");
    expect(report.products[1].type).toBe("kupat_gemel");
  });

  it("rejects an unknown type, a missing balance and different as-of dates", () => {
    expect(clearingKind("bitcoin")).toBeNull();
    const unknown = parseClearingHouseCsv(
      ["policy_number,provider,type,balance,as_of", "1,A,bitcoin,100,2026-06-30"].join("\n"),
    );
    expect(unknown).toContain("unknown product type");
    const missing = parseClearingHouseCsv(
      ["policy_number,provider,type,balance,as_of", "1,A,pension,,2026-06-30"].join("\n"),
    );
    expect(missing).toContain("balance");
    const dates = parseClearingHouseCsv(
      [
        "policy_number,provider,type,balance,as_of",
        "1,A,pension,100,2026-06-30",
        "2,A,pension,100,2026-05-31",
      ].join("\n"),
    );
    expect(dates).toContain("different as-of dates");
    const noRows = parseClearingHouseCsv("policy_number,provider,type,balance,as_of");
    expect(noRows).toContain("at least one product");
  });

  it("refuses a declared total that does not match the rows", () => {
    const report = parseClearingHouseJson({
      totalSavings: 999,
      products: [
        { policyNumber: "1", provider: "A", type: "pension", balance: 100, asOf: "2026-06-30" },
      ],
    });
    expect(report).toContain("does not match the product sum");
    expect(report).toContain("check the extraction");
  });

  it("splits quoted CSV cells", () => {
    expect(splitCsvLine('a,"b,c","d""e",f')).toEqual(["a", "b,c", 'd"e', "f"]);
    expect(splitCsvLine('2" pipe,30,next')).toEqual(['2" pipe', "30", "next"]);
    expect(splitCsvLine('a,"b,c",d')).toEqual(["a", "b,c", "d"]);
  });
});

describe("clearing house duplicates, summary and masking", () => {
  const report = (() => {
    const parsed = parseClearingHouseJson({
      totalSavings: 150,
      products: [
        { policyNumber: "00123", provider: "A", type: "pension", balance: 100, asOf: "2026-06-30" },
        {
          policyNumber: "00456",
          provider: "A",
          type: "study_fund",
          balance: 50,
          asOf: "2026-06-30",
        },
      ],
    });
    if (typeof parsed === "string") throw new Error(parsed);
    return parsed;
  })();

  it("uses provider, policy number and type as the identity", () => {
    expect(clearingIdentity({ provider: " A ", policyNumber: "00123", type: "pension" })).toBe(
      clearingIdentity({ provider: "a", policyNumber: "00123", type: "pension" }),
    );
  });

  it("reports a second copy inside the report and against existing products", () => {
    const duplicates = clearingDuplicates(
      [...report.products, { ...report.products[0], balance: 10 }],
      [{ provider: "A", policyNumber: "00456", type: "study_fund" }],
    );
    expect(duplicates).toHaveLength(2);
    expect(duplicates.map((entry) => entry.policyNumber).sort()).toEqual(["00123", "00456"]);
    expect(duplicates.find((entry) => entry.policyNumber === "00123")?.count).toBe(2);
  });

  it("sums by product kind and lists the tracks", () => {
    const summary = clearingSummary(report);
    expect(summary).toMatchObject({
      totalSavings: 150,
      products: 2,
      byKind: { pension: 100, provident: 0, study_fund: 50, manager_insurance: 0 },
    });
    expect(summary.tracks).toEqual([]);
  });

  it("masks a policy number to its last four digits", () => {
    expect(maskPolicyNumber("000111222")).toBe("····1222");
    expect(maskPolicyNumber("1234")).toBe("1234");
    expect(maskPolicyNumber(null)).toBeNull();
  });
});

describe("clearing house import", () => {
  let testDb: TestDatabase;
  let client: SqlClient;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_pension_clearing");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    await closeV3Databases();
    await testDb?.close();
    await stopSharedPostgres();
  });

  beforeEach(async () => {
    await client.query("DELETE FROM asset_snapshots");
    await client.query("DELETE FROM assets");
    await client.query("DELETE FROM insurance_policies");
    await client.query("DELETE FROM pension_reports");
  });

  const count = async (sql: string) => Number((await client.get<{ n: string }>(sql))?.n ?? 0);

  it("imports every product as a pension asset and re-imports without duplicates", async () => {
    const report = parseClearingHouseCsv(CSV);
    if (typeof report === "string") throw new Error(report);
    const first = await importPensionReport(1, report);
    expect(first).toMatchObject({ products: 2, created: 2, updated: 0 });
    expect(await count("SELECT COUNT(*) AS n FROM assets")).toBe(2);
    expect(await count("SELECT COUNT(*) AS n FROM asset_snapshots WHERE date = '2026-06-30'")).toBe(
      2,
    );

    const second = await importPensionReport(1, report);
    expect(second).toMatchObject({ created: 0, updated: 2 });
    expect(await count("SELECT COUNT(*) AS n FROM assets")).toBe(2);
    expect(await count("SELECT COUNT(*) AS n FROM pension_reports")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM asset_snapshots")).toBe(2);
  });
});
