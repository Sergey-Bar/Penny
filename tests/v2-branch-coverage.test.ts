import { describe, expect, it } from "vitest";
import {
  parseClearingHouseCsv,
  parseClearingHouseJson,
  splitCsvLine,
} from "@/lib/pension-clearing";
import {
  connectorConsentText,
  parseConnectorOutput,
  type ConnectorOutput,
} from "@/lib/connector-contract";
import {
  APP_IMPORT_PRESETS,
  appPreset,
  applyCategoryMapping,
  dryRunCounts,
  readAppCsv,
  rememberCategoryMapping,
  resolveColumns,
} from "@/lib/import/app-presets";
import {
  tagTotals,
  tagBudgetProgress,
  parseTagBudgets,
  mergeTags,
  fiftyThirtyTwenty,
} from "@/lib/tag-budgets";
import {
  birthLeavePlan,
  childPlan,
  coachingMode,
  estateChecklist,
  serviceGrantStatus,
  stageScenario,
  teenMode,
  weddingPlan,
} from "@/lib/life-hub";
import { calendarHeatmap, heatmapSummary, heatmapWeeks } from "@/lib/calendar-heatmap";
import {
  checkWriteCall,
  decideDraft,
  draftWrite,
  validateWriteArgs,
  type MCPToken,
} from "@/lib/mcp-write";
import {
  holdingFromEvents,
  parseHoldingEvent,
  splitAdjustedBasis,
  totalReturn,
} from "@/lib/corporate-actions";
import {
  concentration,
  esppValue,
  grantPosition,
  parseEquityGrant,
  vestingSchedule,
} from "@/lib/equity";
import {
  baseCurrency,
  convert,
  convertedTotal,
  currencyInfo,
  parseCustomCurrency,
  rateOf,
} from "@/lib/currencies";
import {
  affordability,
  cashToClose,
  closingCosts,
  loanFromPayment,
  mortgageMetrics,
  ownershipCosts,
  purchaseTax,
  rentalYield,
  saleProceeds,
} from "@/lib/housing";
import { nonBaseExposure, portfolioAnalytics } from "@/lib/portfolio-analytics";
import {
  nationalInsuranceRange,
  nationalInsuranceSource,
  otherAnnuitySource,
  pensionLiquidity,
} from "@/lib/retirement-income";
import {
  goalStatus,
  householdGoals,
  splitGoal,
  visibleGoal,
  yearlyToMonthly,
} from "@/lib/shared-goals";
import {
  estimateSale,
  estimateYear,
  defaultTaxProfile,
  offsetLosses,
  taxForm,
  taxSource,
  whatIfSell,
} from "@/lib/tax-center";
import { estimate161d } from "@/lib/form-161d";
import { parsePayslip } from "@/lib/payslip";
import {
  weightedApr,
  monthlyPayment,
  totalInterest,
  installmentPlan,
  refinanceComparison,
} from "@/lib/debt";
import { registryImportPlan, parseHarHaBituachJson } from "@/lib/har-habituach";
import { alternativeShare, staleAlternatives, validateAlternative } from "@/lib/alternatives";
import { cardBillingMonth, cardBillingPeriod, nextChargeDate } from "@/lib/card-month";

describe("clearing house edge branches", () => {
  it("accepts an array, named meta and rejects malformed input", () => {
    expect(
      parseClearingHouseJson([
        { policy: "1", company: "A", type: "pension", balance: 100, date: "2026-06-30" },
      ]),
    ).not.toBeTypeOf("string");
    expect(parseClearingHouseJson(null)).toContain("expected");
    expect(parseClearingHouseJson({ rows: "x" })).toContain("missing products");
    expect(parseClearingHouseCsv("")).toContain("header");
    expect(parseClearingHouseCsv("a,b,c\n,,,")).toContain("at least one product");
    expect(splitCsvLine('"a""b",c')).toEqual(['a"b', "c"]);
  });

  it("rejects unknown type, missing provider/policy, bad fee and too many rows", () => {
    const row = (over: Record<string, unknown>) => ({
      policy: "1",
      company: "A",
      type: "pension",
      balance: 1,
      date: "2026-06-30",
      ...over,
    });
    expect(parseClearingHouseJson([row({ type: "?" })])).toContain("unknown product type");
    expect(parseClearingHouseJson([row({ company: "" })])).toContain("missing provider");
    expect(parseClearingHouseJson([row({ policy: "" })])).toContain("missing policy");
    expect(parseClearingHouseJson([row({ deposit_fee: 101 })])).toContain("deposit fee");
    expect(parseClearingHouseJson([row({ balance_fee: 101 })])).toContain("balance fee");
    expect(parseClearingHouseJson(Array.from({ length: 201 }, () => row({})))).toContain(
      "more than",
    );
    expect(parseClearingHouseJson([row({ balance: "x" })])).toContain("balance");
  });
});

describe("connector contract edge branches", () => {
  const base: ConnectorOutput = {
    connector: {
      id: "ref",
      name: "Ref",
      version: "1.0.0",
      contract: 1,
      auth: "file",
      capabilities: ["accounts"],
      mode: "read-only",
    },
    accounts: [
      { externalId: "a", name: "A", kind: "bank", currency: "ILS", balance: 1, asOf: "2026-12-08" },
    ],
    transactions: [],
    asOf: "2026-12-08",
  };

  it("rejects a malformed descriptor and account fields", () => {
    expect(parseConnectorOutput(null)).toContain("expected");
    expect(parseConnectorOutput({ ...base, connector: null })).toContain("connector");
    expect(
      parseConnectorOutput({ ...base, connector: { ...base.connector, contract: 2 } }),
    ).toContain("contract");
    expect(parseConnectorOutput({ ...base, connector: { ...base.connector, id: "!" } })).toContain(
      "id",
    );
    expect(
      parseConnectorOutput({ ...base, connector: { ...base.connector, version: "x" } }),
    ).toContain("semver");
    expect(
      parseConnectorOutput({ ...base, connector: { ...base.connector, auth: "x" } }),
    ).toContain("auth");
    expect(
      parseConnectorOutput({ ...base, connector: { ...base.connector, capabilities: ["x"] } }),
    ).toContain("capability");
    expect(
      parseConnectorOutput({ ...base, connector: { ...base.connector, capabilities: [] } }),
    ).toContain("capabilities");
  });

  it("rejects bad accounts and transactions", () => {
    expect(parseConnectorOutput({ ...base, accounts: [{}] })).toContain("externalId");
    expect(
      parseConnectorOutput({ ...base, accounts: [base.accounts[0], base.accounts[0]] }),
    ).toContain("duplicate");
    expect(
      parseConnectorOutput({ ...base, accounts: [{ ...base.accounts[0], currency: "!" }] }),
    ).toContain("currency");
    expect(
      parseConnectorOutput({ ...base, accounts: [{ ...base.accounts[0], balance: -1 }] }),
    ).toContain("balance");
    expect(
      parseConnectorOutput({ ...base, accounts: [{ ...base.accounts[0], asOf: "x" }] }),
    ).toContain("asOf");
    expect(
      parseConnectorOutput({ ...base, accounts: [{ ...base.accounts[0], kind: "x" }] }),
    ).toContain("kind");
    expect(
      parseConnectorOutput({
        ...base,
        transactions: [
          {
            externalId: "t",
            accountExternalId: "a",
            date: "2026-12-08",
            amount: 0,
            currency: "ILS",
            description: "x",
          },
        ],
      }),
    ).toContain("amount");
    expect(
      parseConnectorOutput({
        ...base,
        transactions: [
          {
            externalId: "t",
            accountExternalId: "a",
            date: "2026-12-08",
            amount: 1,
            currency: "ILS",
            description: "",
          },
        ],
      }),
    ).toContain("description");
    expect(parseConnectorOutput({ ...base, accounts: "x" })).toContain("accounts");
    expect(parseConnectorOutput({ ...base, transactions: "x" })).toContain("transactions");
    expect(parseConnectorOutput({ ...base, asOf: "x" })).toContain("asOf");
    expect(connectorConsentText(base.connector)).toContain("accounts");
  });
});

describe("app presets edge branches", () => {
  it("reads every preset and rejects bad headers", () => {
    for (const preset of APP_IMPORT_PRESETS) {
      const date =
        preset.dateOrder === "mdy"
          ? "12/31/2026"
          : preset.dateOrder === "ymd"
            ? "2026/12/31"
            : "31/12/2026";
      const header =
        preset.columns.date[0] +
        "," +
        preset.columns.description[0] +
        "," +
        preset.columns.amount[0];
      const out = readAppCsv(`${header}\n${date},x,-1`, preset);
      expect(out.rows.length).toBe(1);
    }
    expect(readAppCsv("", appPreset("ynab")!)).toEqual({ rows: [], skipped: 0, unmapped: 0 });
    expect(readAppCsv("Date,Payee,Amount\nbad,x,1", appPreset("ynab")!).skipped).toBe(1);
    expect(resolveColumns(appPreset("ynab")!, ["date", "payee", "amount"])).toEqual({
      date: 0,
      description: 1,
      amount: 2,
    });
  });

  it("handles a missing category, inflow without outflow and mappings", () => {
    const preset = appPreset("ynab")!;
    const rows = readAppCsv(
      "Date,Payee,Outflow,Inflow\n01/31/2026,A,,5\n01/31/2026,B,3,",
      preset,
    ).rows;
    expect(rows.map((row) => row.amount)).toEqual([5, -3]);
    expect(readAppCsv("Date,Payee,Amount\n01/31/2026,A,(10)", preset).rows[0].amount).toBe(-10);
    const mapping = rememberCategoryMapping(null, "ynab", { A: "B" }, "2026-12-08");
    expect(
      applyCategoryMapping(
        [{ date: "x", description: "y", amount: 1, category: null, memo: null, account: null }],
        mapping,
      )[0].unmapped,
    ).toBe(true);
    expect(dryRunCounts(rows, new Set(), 1, mapping)).toMatchObject({ skipped: 1 });
  });
});

describe("tag and goal edge branches", () => {
  it("covers invalid budget payloads and merge warnings", () => {
    expect(parseTagBudgets([{ tag: "a", monthlyAmount: 1, class: "x" }])).toContain("class");
    expect(parseTagBudgets([{ tag: "a", monthlyAmount: -1 }])).toContain("amount");
    expect(
      parseTagBudgets(Array.from({ length: 51 }, (_, i) => ({ tag: `t${i}`, monthlyAmount: 1 }))),
    ).toContain("too many");
    expect(mergeTags([{ tag: "a", monthlyAmount: 1 }], "a", "b").warnings[0]).toContain(
      "no budget",
    );
    expect(tagTotals([{ amount: 0, kind: "expense", tags: ["a"] }])[0].share).toBe(0);
    expect(tagBudgetProgress({ tag: "missing", monthlyAmount: 10 }, [])).toEqual({
      tag: "missing",
      budget: 10,
      spent: 0,
      remaining: 10,
      usedPct: 0,
    });
    expect(
      fiftyThirtyTwenty(
        [{ amount: 10, kind: "expense", tags: ["a"] }],
        [{ tag: "a", monthlyAmount: 10, class: "need" }],
        100,
      ).pct.need,
    ).toBe(100);
  });

  it("covers missing goal, visibility and split branches", () => {
    expect(yearlyToMonthly(-1)).toBe(0);
    expect(
      splitGoal(
        {
          id: 1,
          name: "x",
          targetAmount: 1,
          targetDate: null,
          currency: "ILS",
          visibility: "household",
          accounts: [],
          monthlyContribution: 0,
        },
        [],
      ),
    ).toMatchObject({ valid: false });
    expect(
      splitGoal(
        {
          id: 1,
          name: "x",
          targetAmount: 1,
          targetDate: null,
          currency: "ILS",
          visibility: "household",
          accounts: [],
          monthlyContribution: 100,
        },
        [{ memberId: "a", sharePct: 200 }],
      ).valid,
    ).toBe(false);
    expect(
      goalStatus({
        id: 1,
        name: "x",
        saved: 0,
        target: 1,
        progressPct: 0,
        monthlyContribution: 0,
        reach: null,
        slipMonths: null,
        hidden: false,
      }),
    ).toBe("unreachable");
    expect(
      goalStatus({
        id: 1,
        name: "x",
        saved: 1,
        target: 1,
        progressPct: 100,
        monthlyContribution: 0,
        reach: null,
        slipMonths: null,
        hidden: false,
      }),
    ).toBe("reached");
    expect(
      visibleGoal(
        {
          id: 1,
          name: "x",
          targetAmount: 1,
          targetDate: null,
          currency: "ILS",
          visibility: "private",
          ownerMemberId: "a",
          accounts: [],
          monthlyContribution: 0,
        },
        "b",
      ).hidden,
    ).toBe(true);
    expect(householdGoals([], "a")).toEqual([]);
  });
});

describe("life hub edge branches", () => {
  it("covers ages, teen boundaries and plans with zero inputs", () => {
    expect(teenMode(13, 0)?.needsApprovalAbove).toBe(0);
    expect(teenMode(17, 10)).not.toBeNull();
    expect(teenMode(18, 10)).toBeNull();
    const plan = childPlan({
      memberId: "c",
      name: "C",
      birthYear: 1990,
      monthlyAllowance: 0,
      monthlyBudget: 0,
    });
    expect(plan.stage).toBe("adult");
    expect(plan.allowanceCoversPct).toBe(0);
    expect(plan.checks).toContain("teenMode");
  });

  it("covers grant, wedding, leave, estate and scenario branches", () => {
    expect(
      serviceGrantStatus(
        { releaseDate: "2026-01-01", serviceMonths: 0, monthlyGrant: 0 },
        "2026-01-01",
      ).amount,
    ).toBe(0);
    expect(weddingPlan({ budget: 0, guests: 0, costPerGuest: 0 }).giftCoverPct).toBe(0);
    expect(birthLeavePlan({ months: 0, replacementPct: 0, monthlySalary: 0 }).totalGap).toBe(0);
    expect(
      estateChecklist({
        hasWill: true,
        hasPOA: true,
        beneficiariesReviewed: true,
        guardianshipSet: true,
        hasDigitalInventory: true,
      }).every((check) => check.done),
    ).toBe(true);
    expect(coachingMode({ gentle: false, hasRecentHardEvent: false, focusStage: false })).toBe(
      "normal",
    );
    expect(stageScenario("birth")?.link).toBe("/plan");
    expect(stageScenario("nope")).toBeNull();
  });
});

describe("calendar and portfolio edge branches", () => {
  it("handles empty, invalid and one-day ranges", () => {
    expect(calendarHeatmap([], "2026-01-01", "2026-01-01").cells).toHaveLength(1);
    expect(heatmapWeeks([])).toEqual([]);
    expect(heatmapSummary(calendarHeatmap([], "2026-01-01", "2026-01-01")).activePct).toBe(0);
    const big = calendarHeatmap([], "2020-01-01", "2026-01-01");
    expect(big.cells).toEqual([]);
    const one = calendarHeatmap(
      [
        {
          id: "1",
          date: "2026-01-01",
          title: "x",
          kind: "bill",
          source: "s",
          amount: null,
          confidence: 1,
          asOf: "2026-01-01",
        },
      ],
      "2026-01-01",
      "2026-01-01",
    );
    expect(one.cells[0]).toMatchObject({ count: 1, amount: 0, level: 4 });
  });

  it("handles an empty portfolio and no movers", () => {
    const empty = portfolioAnalytics([]);
    expect(empty.total).toBe(0);
    expect(empty.concentration.top).toBeNull();
    expect(empty.dayChange.pct).toBe(0);
    expect(
      portfolioAnalytics([
        {
          id: 1,
          name: "X",
          symbol: null,
          type: "cash",
          currency: "ILS",
          valueIls: 100,
          changeDay: null,
        },
      ]).dayChange.movers,
    ).toEqual([]);
    expect(nonBaseExposure([], "ILS")).toEqual([]);
  });
});

describe("mcp, corporate and equity edge branches", () => {
  it("validates every write tool and draft decisions", () => {
    const token: MCPToken = {
      hash: "x",
      label: "L",
      scopes: ["write"],
      workspaceIds: [1],
      createdAt: "2026-12-08",
    };
    const call = {
      tool: "set_budget" as const,
      workspaceId: 1,
      args: { categoryId: 1, amount: 1 },
      scopes: ["write"],
    };
    expect(checkWriteCall(call, token, [1], { PENNY_MCP_WRITE: "1" })).toBeNull();
    expect(validateWriteArgs("add_transaction", {})).toContain("date");
    const draft = draftWrite(
      { tool: "create_goal", workspaceId: 1, args: { name: "G", amount: 1 }, scopes: ["write"] },
      "L",
      "2026-12-08T00:00:00Z",
    );
    expect(decideDraft(draft.draft, "rejected", "Dana", "2026-12-08T00:01:00Z").draft.status).toBe(
      "rejected",
    );
    expect(validateWriteArgs("unknown" as never, {})).toBe("unknown write tool");
  });

  it("handles oversell, bad splits and options without a strike", () => {
    const pos = holdingFromEvents([
      { id: 1, date: "2026-01-01", kind: "buy", quantity: 1, price: 10, fee: 0 },
      { id: 2, date: "2026-01-02", kind: "sell", quantity: 5, price: 10, fee: 0 },
      { id: 3, date: "2026-01-03", kind: "split", quantity: 0, price: 0, fee: 0 },
    ]);
    expect(pos.quantity).toBe(0);
    expect(pos.splits).toBe(0);
    expect(splitAdjustedBasis(100, 0, 2).costPerUnit).toBe(0);
    expect(
      totalReturn(
        {
          quantity: 0,
          costBasis: 0,
          realized: 0,
          dividendsGross: 0,
          dividendTax: 0,
          dividendsNet: 0,
          splits: 0,
          lastSplitRatio: 1,
        },
        0,
      ).total,
    ).toBe(0);
    expect(parseHoldingEvent({ date: "2026-01-01", kind: "withholding" })).toMatchObject({
      kind: "withholding",
    });
    expect(
      parseHoldingEvent({ date: "2026-01-01", kind: "buy", quantity: 1, price: 1, fee: -1 }),
    ).toContain("fee");
    const grant = {
      id: "g",
      kind: "option" as const,
      company: "A",
      symbol: null,
      currency: "USD",
      grantDate: "2026-01-01",
      totalUnits: 1,
      vestingMonths: 1,
      strike: null,
      price: null,
    };
    expect(grantPosition(grant, "2027-01-01").totalValue).toBeNull();
    expect(vestingSchedule({ ...grant, cliffMonths: 1 })).toHaveLength(1);
    expect(concentration(0, 0).share).toBe(0);
    expect(esppValue({ units: 0, marketPrice: 0, discountPct: 100 }).cost).toBe(0);
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: "",
        grantDate: "2026-01-01",
        totalUnits: 1,
        vestingMonths: 1,
      }),
    ).toContain("company");
  });
});

describe("currency, housing and retirement edge branches", () => {
  it("handles custom currencies, missing rates and base conversion", () => {
    const custom = parseCustomCurrency({ code: "PTS", name: "Points", decimals: 0 });
    expect(typeof custom === "string" ? custom : custom.kind).toBe("custom");
    expect(currencyInfo("PTS", [{ code: "PTS", name: "P", symbol: "p", decimals: 0 }])?.code).toBe(
      "PTS",
    );
    expect(baseCurrency("PTS", [{ code: "PTS", name: "P", symbol: "p", decimals: 0 }])).toBe("PTS");
    expect(convert(1, "ILS", "ILS", {}).noRate).toBe(false);
    expect(convert(NaN, "ILS", "USD", { USD: 1 }).noRate).toBe(true);
    expect(rateOf("USD", { USD: 0 }, [])).toBeNull();
    expect(convertedTotal([], "ILS", {}).total).toBe(0);
  });

  it("handles zero prices, LTV binding and empty sales", () => {
    expect(purchaseTax(0, "first").tax).toBe(0);
    expect(closingCosts({ price: 0 }).total).toBeGreaterThan(0);
    expect(cashToClose({ price: 0, downPayment: 10 }).loanNeeded).toBe(0);
    expect(mortgageMetrics({ price: 0, downPayment: 0, annualRatePct: 0, termYears: 0 }).ltv).toBe(
      0,
    );
    expect(loanFromPayment(0, 5, 10)).toBe(0);
    expect(loanFromPayment(100, 0, 10)).toBe(12_000);
    expect(
      ownershipCosts({ arnonaYearly: 0, vaadMonthly: 0, insuranceYearly: 0, maintenanceYearly: 0 })
        .totalMonthly,
    ).toBe(0);
    expect(rentalYield({ monthlyRent: 0, propertyValue: 0 }).grossYield).toBe(0);
    expect(saleProceeds({ salePrice: 0, purchasePrice: 0, mortgageBalance: 0 }).netProceeds).toBe(
      0,
    );
    const affordable = affordability({
      monthlyIncome: 10_000,
      equity: 0,
      annualRatePct: 5,
      termYears: 10,
    });
    expect(affordable.bindingLimit).toBe("ltv");
    expect(monthlyPayment(0, 5, 10)).toBe(0);
    expect(totalInterest(0, 5, 10)).toBe(0);
    expect(installmentPlan({ price: 0, months: 0 }).markup).toBe(0);
    expect(weightedApr([])).toBe(0);
    expect(
      refinanceComparison({
        balance: 0,
        currentApr: 5,
        currentMonths: 10,
        nextApr: 4,
        nextMonths: 10,
        fees: 10,
      }).breakEvenMonths,
    ).toBeNull();
  });

  it("keeps National Insurance and annuity branches safe", () => {
    expect(
      nationalInsuranceRange(otherAnnuitySource({ id: "a", label: "a", monthlyAmount: 1 })),
    ).toBeNull();
    expect(nationalInsuranceSource({ contributionYears: 0 }).monthlyAmount).toBe(1_838);
    expect(
      pensionLiquidity({
        type: "study_fund",
        joinDate: null,
        liquidityDate: null,
        status: "inactive",
      }).state,
    ).toBe("conditionally_liquid");
    expect(
      pensionLiquidity({ type: "study_fund", joinDate: "x", liquidityDate: null, status: "active" })
        .state,
    ).toBe("locked");
  });
});

describe("tax, payslip and registry edge branches", () => {
  it("handles no profile income, offsets and unknown forms", () => {
    const profile = defaultTaxProfile(2026);
    expect(
      estimateSale(profile, {
        acquiredAt: "2020-01-01",
        soldAt: "2026-01-01",
        costIls: 0,
        proceedsIls: 0,
      }).estimatedTax,
    ).toBe(0);
    expect(offsetLosses(0, 0, 0).taxableGain).toBe(0);
    expect(estimateYear(profile, 0, 0).estimatedTax).toBe(0);
    expect(
      whatIfSell(
        profile,
        { acquiredAt: "2020-01-01", soldAt: "2026-01-01", costIls: 100, proceedsIls: 100 },
        { years: 1, annualReturnPct: -10, annualCpiPct: 0 },
      ).tradeOff,
    ).toContain("selling now");
    expect(taxForm("nope")).toBeNull();
    expect(taxSource("nope")).toBeNull();
    expect(
      estimate161d({
        monthlyPension: 0,
        serviceYears: 0,
        pastExemptSeverance: 100,
        pastExemptConversion: 0,
      }).severanceReduction,
    ).toBe(0);
    expect(
      parsePayslip({
        month: "2026-01",
        lines: [{ code: "g", label: "g", amount: "x" as never, kind: "gross" }],
      }),
    ).toContain("invalid");
  });

  it("handles empty registry and invalid alternative values", () => {
    expect(parseHarHaBituachJson({ policies: [] })).toContain("no usable");
    expect(registryImportPlan([], []).rows).toEqual([]);
    expect(validateAlternative("nope", {})).toMatchObject({ ok: false });
    expect(alternativeShare([]).alternativePct).toBe(0);
    expect(staleAlternatives([], "2026-12-08")).toEqual([]);
    expect(cardBillingMonth("2026-12-10", { chargeDay: 1, postingDays: 0 })).toBe("2027-01");
    expect(cardBillingPeriod({ chargeDay: 1, postingDays: 0 }, "2026-01").from).toBe("2025-12-02");
    expect(nextChargeDate({ chargeDay: 1, postingDays: 0 }, "2026-12-01")).toBe("2026-12-01");
  });
});
