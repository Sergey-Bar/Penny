import { describe, expect, it } from "vitest";
import {
  createFundComparisonProvider,
  fundInputsFromSnapshots,
  licensedFundComparison,
  linkOnlyFundComparison,
  type FundComparisonResult,
} from "@/server/pension/fund-comparison";
import type { PensionSnapshotRow } from "@penny/db";

const base = {
  id: 1,
  fundId: "fund-1",
  manager: "Manager A",
  wrapper: "comprehensive_pension",
  track: "general",
  trackFamily: "general",
  periodMonths: 12,
  returnNet: 0.06,
  returnGross: null,
  feeStructure: { managementPct: 0.5, depositPct: 0 },
  sharpe: 0.8,
  aum: 100,
  risk: "medium",
  liquidity: null,
  taxEvent: null,
  source: "licensed-feed",
  attribution: "Licensed feed 2026",
  licenceReference: "agreement-2026",
  fetchedAt: "2026-12-23T00:00:00.000Z",
  expiresAt: null,
  asOf: "2026-12-01",
} satisfies PensionSnapshotRow;

describe("FundComparisonProvider", () => {
  it("falls back to a link-only comparison with no rows when there is no licensed feed", async () => {
    const provider = linkOnlyFundComparison();
    expect(provider.source).toBe("link_only");
    const result: FundComparisonResult = await provider.compare({
      objective: "fees",
      wrapper: "comprehensive_pension",
    });
    expect(result).toMatchObject({ licensed: false, linkOnly: true, rows: [] });
    expect(result.mygemelUrl).toContain("mygemel.net");
  });

  it("treats snapshots without a licence reference as link-only", async () => {
    const unlicensed = { ...base, licenceReference: null } as unknown as PensionSnapshotRow;
    const provider = licensedFundComparison([unlicensed]);
    expect(provider.source).toBe("link_only");
    expect((await provider.compare({})).linkOnly).toBe(true);
  });

  it("compares dated licensed snapshots, collapsing periods per fund and never inventing missing values", async () => {
    const rows: PensionSnapshotRow[] = [
      base,
      { ...base, id: 2, periodMonths: 36, returnNet: null, returnGross: null },
      {
        ...base,
        id: 3,
        fundId: "fund-2",
        manager: "Manager B",
        feeStructure: { managementPct: 0.2 },
      },
    ];
    const inputs = fundInputsFromSnapshots(rows);
    expect(inputs).toHaveLength(2);
    expect(inputs.find((row) => row.id === "fund-1")?.returns).toMatchObject({
      "12": 0.06,
      "36": null,
    });
    const provider = licensedFundComparison(rows);
    expect(provider.source).toBe("licensed_snapshot");
    const result = await provider.compare({ objective: "fees" });
    expect(result.licensed).toBe(true);
    expect(result.rows.map((row) => row.id)).toEqual(["fund-2", "fund-1"]);
    expect(result.rows[0].asOf).toBe("2026-12-01");
    expect(result.rows[0].attribution).toBe("Licensed feed 2026");
  });

  it("loads the provider from the repository", async () => {
    const client = {
      all: async () => [],
      get: async () => undefined,
      query: async () => ({}),
      run: async () => ({}),
      transaction: async <T>(fn: (tx: never) => Promise<T>) => fn({} as never),
    } as never;
    const provider = await createFundComparisonProvider(client, "1");
    expect(provider.source).toBe("link_only");
  });
});
