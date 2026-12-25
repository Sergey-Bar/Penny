import { describe, expect, it } from "vitest";
import { IL } from "@/lib/il-defaults";
import {
  buildPensionHoldings,
  inactivePensionFunds,
  pensionDepositGap,
  pensionDivisionRows,
  reportedYearToDateDeposit,
  studyFundLiquidityDate,
  studyFundLiquidityEvents,
  type PensionHolding,
  type PensionSnapshot,
} from "@/lib/pension-overview";
import { parsePensionMeta } from "@/lib/pension-meta";

const holding = (over: Partial<PensionHolding> = {}): PensionHolding => ({
  assetId: 1,
  name: "Pension fund",
  type: "pension",
  member: null,
  provider: null,
  status: "active",
  balance: 100_000,
  balanceAsOf: "2026-06-30",
  joinDate: "2015-01-01",
  lastDeposit: "2026-11-01",
  regularDeposit: 1_500,
  feeDeposit: 1.5,
  feeBalance: 0.15,
  liquidityDate: null,
  reportAsOf: "2026-06-30",
  reportId: "3",
  ...over,
});

describe("pension meta for old and new report rows", () => {
  it("treats a missing or broken details value as an active fund with no extras", () => {
    expect(parsePensionMeta(null)).toMatchObject({
      member: null,
      status: "active",
      joinDate: null,
      lastDeposit: null,
      liquidityDate: null,
      reportId: null,
    });
    expect(parsePensionMeta("{not json")).toMatchObject({ status: "active", member: null });
    expect(parsePensionMeta(JSON.stringify({ status: "לא פעיל" }))).toMatchObject({
      status: "inactive",
    });
  });

  it("reads the newer member, report id, liquidity date and deposit object", () => {
    expect(
      parsePensionMeta({
        member: "Dana",
        reportId: 7,
        liquidityDate: "2032-06-30",
        lastDeposit: { date: "2026-05-01", amount: 1_200 },
        regularDeposit: 1_200,
        status: "active",
      }),
    ).toMatchObject({
      member: "Dana",
      reportId: "7",
      liquidityDate: "2032-06-30",
      lastDeposit: "2026-05-01",
      regularDeposit: 1_200,
    });
    expect(
      parsePensionMeta({ lastDeposit: { date: "01.05.2026" }, liquidityDate: "30.06.2032" }),
    ).toMatchObject({ lastDeposit: "2026-05-01", liquidityDate: "2032-06-30" });
  });
});

describe("pension holdings read model", () => {
  it("builds holdings from asset rows, including old rows without details", () => {
    const snapshots = new Map<number, PensionSnapshot[]>([
      [1, [{ date: "2025-12-31", valueIls: 80_000 }]],
      [2, [{ date: "2026-05-31", valueIls: 120_000 }]],
    ]);
    const holdings = buildPensionHoldings(
      [
        {
          id: 1,
          name: "Old fund",
          type: "pension",
          manualValue: 100_000,
          feeDeposit: null,
          feeBalance: 0.2,
          monthlyDeposit: 900,
          details: null,
        },
        {
          id: 2,
          name: "Study fund",
          type: "study_fund",
          manualValue: 90_000,
          feeDeposit: null,
          feeBalance: null,
          monthlyDeposit: null,
          details: JSON.stringify({
            member: "Dana",
            provider: "House A",
            joinDate: "2020-01-15",
            liquidityDate: "2026-01-15",
          }),
        },
        {
          id: 3,
          name: "Not a pension",
          type: "stock",
          manualValue: 1_000,
          feeDeposit: null,
          feeBalance: null,
          monthlyDeposit: null,
        },
      ],
      snapshots,
      "2026-12-06",
    );
    expect(holdings).toHaveLength(2);
    expect(holdings[0]).toMatchObject({
      assetId: 1,
      balance: 80_000,
      balanceAsOf: "2025-12-31",
      regularDeposit: 900,
      feeBalance: 0.2,
      feeDeposit: null,
    });
    expect(holdings[1]).toMatchObject({
      member: "Dana",
      provider: "House A",
      joinDate: "2020-01-15",
      liquidityDate: "2026-01-15",
      balance: 120_000,
    });
  });

  it("keeps two members apart and lists only inactive funds with a balance", () => {
    const funds = [
      holding({ assetId: 1, status: "active", member: "Dana", balance: 200_000 }),
      holding({
        assetId: 2,
        status: "inactive",
        member: "Yossi",
        balance: 12_000,
        feeBalance: null,
      }),
      holding({ assetId: 3, status: "inactive", member: "Dana", balance: 0 }),
    ];
    const inactive = inactivePensionFunds(funds);
    expect(inactive).toHaveLength(1);
    expect(inactive[0].fund).toMatchObject({
      assetId: 2,
      member: "Yossi",
      feeBalance: null,
    });
    expect(inactive[0].action).toBe("merge");

    expect(inactivePensionFunds([funds[1], funds[2]])[0].action).toBe("move");
    expect(inactivePensionFunds([funds[0], funds[2]])).toEqual([]);
  });
});

describe("study-fund liquidity dates", () => {
  it("prefers the report's own liquidity date over the computed six-year date", () => {
    expect(
      studyFundLiquidityDate(
        holding({
          type: "study_fund",
          joinDate: "2018-01-10",
          liquidityDate: "2031-03-01",
          reportAsOf: "2026-06-30",
        }),
      ),
    ).toBe("2031-03-01");
  });

  it("computes six years from the first deposit, the report date, or the last deposit", () => {
    expect(
      studyFundLiquidityDate(
        holding({
          type: "study_fund",
          joinDate: "2020-03-15",
          liquidityDate: null,
          reportAsOf: "2026-06-30",
        }),
      ),
    ).toBe("2026-03-15");
    expect(
      studyFundLiquidityDate(
        holding({
          type: "study_fund",
          joinDate: null,
          liquidityDate: null,
          reportAsOf: "2026-06-30",
          lastDeposit: "2024-01-01",
        }),
      ),
    ).toBe("2032-06-30");
  });

  it("returns null for no known date, an invalid date, or a non-study fund", () => {
    expect(
      studyFundLiquidityDate(
        holding({
          type: "study_fund",
          joinDate: null,
          reportAsOf: null,
          lastDeposit: null,
          liquidityDate: null,
        }),
      ),
    ).toBeNull();
    expect(
      studyFundLiquidityDate(
        holding({
          type: "study_fund",
          joinDate: null,
          reportAsOf: null,
          lastDeposit: null,
          liquidityDate: "soon",
        }),
      ),
    ).toBeNull();
    expect(
      studyFundLiquidityDate(
        holding({
          type: "study_fund",
          joinDate: "2020-01-01",
          reportAsOf: null,
          lastDeposit: null,
          liquidityDate: "soon",
        }),
      ),
    ).toBe("2026-01-01");
    expect(studyFundLiquidityDate(holding({ type: "pension" }))).toBeNull();
  });

  it("keeps an already-past date and builds calendar rows with the current amount", () => {
    const funds = [
      holding({
        assetId: 5,
        name: "Study fund",
        type: "study_fund",
        joinDate: "2019-02-01",
        balance: 55_000,
      }),
    ];
    expect(studyFundLiquidityDate(funds[0])).toBe("2025-02-01");
    expect(studyFundLiquidityEvents(funds)).toEqual([
      expect.objectContaining({
        assetId: 5,
        amount: 55_000,
        date: "2025-02-01",
        source: expect.stringContaining("kolzchut"),
        year: 2025,
      }),
    ]);
  });
});

describe("missing or late pension deposits", () => {
  it("flags an active fund whose last deposit is at the threshold or older", () => {
    const gap = pensionDepositGap(holding({ lastDeposit: "2026-09-10" }), "2026-12-06");
    expect(gap).toMatchObject({
      assetId: 1,
      expectedMonth: "2026-10",
      lastDeposit: "2026-09-10",
      monthsMissing: 3,
      thresholdMonths: 2,
      reason: "late",
    });
    expect(pensionDepositGap(holding({ lastDeposit: "2026-10-10" }), "2026-12-06")).not.toBeNull();
    expect(pensionDepositGap(holding({ lastDeposit: "2026-11-10" }), "2026-12-06")).toBeNull();
    expect(pensionDepositGap(holding({ lastDeposit: "2026-09-10" }), "2026-02-30")).toBeNull();
  });

  it("never flags an inactive fund and reports a missing last deposit", () => {
    expect(
      pensionDepositGap(holding({ status: "inactive", lastDeposit: "2025-01-01" }), "2026-12-06"),
    ).toBeNull();
    expect(pensionDepositGap(holding({ lastDeposit: null }), "2026-12-06")).toMatchObject({
      expectedMonth: "2026-12",
      lastDeposit: null,
      monthsMissing: null,
      reason: "missing",
    });
  });
});

describe("pension division balances", () => {
  const history = {
    1: [
      { date: "2018-01-01", valueIls: 40_000 },
      { date: "2020-01-01", valueIls: 60_000 },
      { date: "2026-06-30", valueIls: 100_000 },
    ],
    2: [
      { date: "2020-01-01", valueIls: 15_000 },
      { date: "2026-06-30", valueIls: 20_000 },
    ],
  };

  it("uses the nearest snapshot at or before each date, per member", () => {
    const rows = pensionDivisionRows(
      [
        holding({ assetId: 1, member: "Dana", joinDate: "2017-01-01" }),
        holding({ assetId: 2, member: "Yossi", joinDate: "2019-01-01", status: "inactive" }),
      ],
      "2020-06-01",
      "2026-12-31",
      history,
    );
    expect(rows[0]).toMatchObject({
      member: "Dana",
      startBalance: 60_000,
      startAsOf: "2020-01-01",
      separationBalance: 100_000,
      separationAsOf: "2026-06-30",
    });
    expect(rows[1]).toMatchObject({
      member: "Yossi",
      status: "inactive",
      startBalance: 15_000,
      separationBalance: 20_000,
    });
  });

  it("shows zero at the start when the fund opened after the relationship began", () => {
    const [row] = pensionDivisionRows(
      [holding({ joinDate: "2022-03-01" })],
      "2020-01-01",
      "2026-12-31",
      { 1: [{ date: "2026-06-30", valueIls: 90_000 }] },
    );
    expect(row).toMatchObject({
      openedAfterStart: true,
      startBalance: 0,
      startAsOf: null,
      separationBalance: 90_000,
    });
  });

  it("leaves a missing snapshot as null instead of inventing a balance", () => {
    const [row] = pensionDivisionRows(
      [holding({ joinDate: "2018-01-01" })],
      "2020-01-01",
      "2026-12-31",
      {},
    );
    expect(row.startBalance).toBeNull();
    expect(row.separationBalance).toBeNull();
  });
});

describe("ceiling prefill and child-savings constants", () => {
  it("estimates year-to-date deposits from the report's regular deposit", () => {
    expect(reportedYearToDateDeposit(1_000, "2026-12-06")).toBe(12_000);
    expect(reportedYearToDateDeposit(1_000, "2026-03-01")).toBe(3_000);
    expect(reportedYearToDateDeposit(null, "2026-12-06")).toBe(0);
    expect(reportedYearToDateDeposit(0, "2026-12-06")).toBe(0);
  });

  it("keeps the child-savings state deposit in the dated defaults", () => {
    expect(IL.childSavings).toMatchObject({
      year: 2026,
      stateMonthly: 58,
      parentMatchMonthly: 58,
      releaseAges: [18, 21],
      checkedOn: "2026-12-06",
    });
    expect(IL.childSavings.source).toContain("btl.gov.il");
  });
});
