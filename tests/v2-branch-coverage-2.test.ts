import { describe, expect, it } from "vitest";
import {
  clearingDuplicates,
  clearingKind,
  clearingSummary,
  maskPolicyNumber,
  parseClearingHouseCsv,
  parseClearingHouseJson,
  splitCsvLine,
} from "@/lib/pension-clearing";
import {
  APP_IMPORT_PRESETS,
  appPreset,
  applyCategoryMapping,
  dryRunCounts,
  fingerprint,
  readAppCsv,
  rememberCategoryMapping,
  resolveColumns,
} from "@/lib/import/app-presets";
import {
  matchRegistryPolicy,
  parseHarHaBituachCsv,
  parseHarHaBituachJson,
  registryImportPlan,
  toInsurancePolicy,
} from "@/lib/har-habituach";
import {
  checkWriteCall,
  decideDraft,
  draftWrite,
  mcpWriteEnabled,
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
import { calendarHeatmap, heatmapSummary, heatmapWeeks } from "@/lib/calendar-heatmap";
import {
  safeToSpend,
  rolloverBalance,
  overspendAlert,
  sinkingFund,
  paceWarning,
} from "@/lib/budget-insights";

describe("pension clearing deeper branches", () => {
  it("maps aliases, numeric shapes and track shapes", () => {
    expect(clearingKind("קרן פנסיה מקיפה - מסלול כללי")).toBe("pension");
    expect(clearingKind("קופת גמל להשקעה")).toBe("provident");
    expect(clearingKind("ביטוח מנהלים")).toBe("manager_insurance");
    expect(clearingKind("השתלמות")).toBe("study_fund");
    expect(clearingKind("")).toBeNull();
    const report = parseClearingHouseJson({
      total: "1,000",
      products: [
        {
          policy: "1",
          provider: "A",
          type: "pension",
          balance: 500,
          as_of: "2026-06-30",
          tracks: [{ name: "A", share: "50", balance: 10 }],
        },
        {
          policy: "2",
          provider: "A",
          type: "provident",
          balance: 500,
          as_of: "2026-06-30",
          tracks: [{ name: "" }, "B", "C|D"],
        },
      ],
    } as never);
    if (typeof report === "string") throw new Error(report);
    expect(report.totalSavings).toBe(1_000);
    expect(report.products[0].tracks[0]).toMatchObject({ name: "A", share: 50, balance: 10 });
    expect(report.products[1].tracks.map((track) => track.name)).toEqual(["B", "C|D"]);
  });

  it("rejects bad tracks, totals and duplicate keys", () => {
    expect(
      parseClearingHouseCsv(
        "policy,provider,type,balance,as_of\n1,A,pension,1,2026-06-30\ntoo,many",
      ),
    ).toContain("balance");
    expect(
      parseClearingHouseJson({
        total: "x",
        products: [
          { policy: "1", provider: "A", type: "pension", balance: 1, as_of: "2026-06-30" },
        ],
      }),
    ).not.toBeTypeOf("string");
    expect(
      parseClearingHouseJson({
        products: [
          {
            policy: "1",
            provider: "A",
            type: "pension",
            balance: 1,
            as_of: "2026-06-30",
            tracks: 5,
          },
        ],
      }),
    ).not.toBeTypeOf("string");
    expect(parseClearingHouseJson({ products: [] })).toContain("at least one");
    expect(splitCsvLine('a,"b""c",d')).toEqual(["a", 'b"c', "d"]);
    expect(maskPolicyNumber("123")).toBe("123");
    expect(
      clearingDuplicates([{ provider: null, policyNumber: null, type: "pension" } as never]),
    ).toEqual([]);
    const summary = clearingSummary({
      asOf: "2026-06-30",
      member: "",
      source: "S",
      file: null,
      issuedAt: null,
      agent: null,
      totalSavings: 100,
      summary: {},
      insurance: [],
      products: [
        {
          type: "pension",
          name: "A",
          provider: "P",
          policyNumber: "1",
          balance: 100,
          feeDeposit: null,
          feeBalance: null,
          employer: null,
          status: "active",
          joinDate: null,
          lastDeposit: null,
          liquidityDate: null,
          regularDeposit: null,
          insuredSalary: null,
          expectedAnnuity: null,
          expectedAnnuityWithDeposits: null,
          agentOfRecord: null,
          tracks: [],
          components: null,
          coverages: [],
          coverageCost: null,
        },
      ],
    });
    expect(summary.depositFee).toBeNull();
    expect(summary.byKind.pension).toBe(100);
  });
});

describe("app presets deeper branches", () => {
  it("reads ymd, dmy, two-digit years and every optional column", () => {
    for (const preset of APP_IMPORT_PRESETS) {
      const line = [
        preset.dateOrder === "ymd"
          ? "2026-12-31"
          : preset.dateOrder === "mdy"
            ? "12/31/26"
            : "31.12.26",
        "desc",
        "-10",
        "cat",
        "memo",
        "acct",
      ].join(",");
      const header = ["Date", "Payee", "Amount", "Category", "Memo", "Account"].join(",");
      const out = readAppCsv(`${header}\n${line}`, preset);
      expect(out.rows[0]?.amount).toBe(-10);
      expect(["memo", null]).toContain(out.rows[0]?.memo ?? null);
      expect(["acct", null]).toContain(out.rows[0]?.account ?? null);
    }
    const ynab = appPreset("ynab")!;
    expect(readAppCsv("Date,Payee,Amount\n13/31/2026,A,1", ynab).skipped).toBe(1);
    expect(readAppCsv("Date,Payee,Amount\n12/31/2026,A,x", ynab).skipped).toBe(1);
    expect(readAppCsv("Date,Payee,Amount\n12/31/2026,,1", ynab).rows[0].description).toBe("");
    expect(resolveColumns(ynab, ["a", "b"])).toEqual({});
    expect(fingerprint({ date: "2026-01-01", amount: -1, description: " A " })).toBe(
      fingerprint({ date: "2026-01-01", amount: -1, description: "a" }),
    );
    expect(fingerprint({ date: "2026-01-01", amount: -1, description: "Shop  TLV" })).toBe(
      fingerprint({ date: "2026-01-01", amount: -1, description: "shop tlv" }),
    );
    const empty = rememberCategoryMapping(null, "ynab", {}, "2026-12-08");
    expect(empty.map).toEqual({});
    expect(applyCategoryMapping([], empty)).toEqual([]);
    expect(dryRunCounts([], new Set(), 0, empty)).toEqual({
      new: 0,
      duplicate: 0,
      skipped: 0,
      unmapped: 0,
    });
    const dangerous = rememberCategoryMapping(
      empty,
      "ynab",
      JSON.parse('{"__proto__":"Food","constructor":"Bills","A":"B"}'),
      "2026-12-09",
    );
    expect(Object.hasOwn(dangerous.map, "__proto__")).toBe(true);
    expect(dangerous.map["__proto__"]).toBe("Food");
    expect(dangerous.map.constructor).toBe("Bills");
    expect(dangerous.map.A).toBe("B");
    expect(
      applyCategoryMapping(
        [
          {
            date: "2026-01-01",
            description: "Shop",
            amount: -1,
            category: "__proto__",
            memo: null,
            account: null,
          },
        ],
        dangerous,
      )[0].mappedCategory,
    ).toBe("Food");
    expect(
      applyCategoryMapping(
        [
          {
            date: "2026-01-01",
            description: "Shop",
            amount: -1,
            category: "toString",
            memo: null,
            account: null,
          },
        ],
        empty,
      )[0].mappedCategory,
    ).toBe("toString");
  });
});

describe("registry deeper branches", () => {
  it("parses an array, maps every kind and rejects bad rows", () => {
    const kinds = [
      "health",
      'שב"ן',
      "life",
      "mortgage life",
      "disability",
      "סיעוד",
      "home",
      "car",
      "travel",
      "other",
    ];
    const policies = parseHarHaBituachJson(
      kinds.map((kind, index) => ({
        insurer: "A",
        type: kind,
        policy_number: `${index + 1}0000`,
        premium: 10,
        start_date: "2026-01-01",
        end_date: "bad",
        insured: "Dana",
        coverage: 100,
      })),
    );
    if (typeof policies === "string") throw new Error(policies);
    expect(policies).toHaveLength(10);
    expect(policies[1].kind).toBe("shaban");
    expect(toInsurancePolicy(policies[1]).name).toContain("Supplementary");
    expect(toInsurancePolicy(policies[8]).name).toContain("Travel");
    expect(toInsurancePolicy(policies[9]).name).toContain("Other");
    expect(parseHarHaBituachCsv("")).toContain("header");
    expect(parseHarHaBituachCsv("insurer,type\nA,pension")).toContain("no usable");
    expect(
      parseHarHaBituachJson([{ insurer: "A", type: "health", policy_number: "1", premium: "x" }]),
    ).toContain("no usable");
    expect(
      parseHarHaBituachJson(
        Array.from({ length: 201 }, (_, i) => ({
          insurer: "A",
          type: "health",
          policy_number: String(i),
          premium: 1,
        })),
      ),
    ).toContain("200");
  });

  it("matches by mask and plans creates/updates", () => {
    const policy = {
      insurer: "A",
      kind: "health" as const,
      policyNumber: "12345678",
      maskedPolicyNumber: "····5678",
      premium: 1,
      startDate: null,
      endDate: null,
      insured: null,
      coverage: null,
    };
    expect(matchRegistryPolicy(policy, [{ id: 1, provider: "A", policyNumber: "5678" }])).toEqual({
      id: 1,
      action: "update",
    });
    expect(matchRegistryPolicy(policy, [{ id: 1, provider: "B", policyNumber: "5678" }])).toEqual({
      id: null,
      action: "create",
    });
    expect(matchRegistryPolicy(policy, [{ id: 1, provider: "A", policyNumber: "" }])).toEqual({
      id: null,
      action: "create",
    });
    expect(registryImportPlan([policy], []).creates).toHaveLength(1);
  });
});

describe("MCP deeper branches", () => {
  const token: MCPToken = {
    hash: "x",
    label: "L",
    scopes: ["write"],
    workspaceIds: [1],
    createdAt: "x",
  };
  it("covers disabled, revoked, scope, workspace and every argument error", () => {
    const call = {
      tool: "add_transaction" as const,
      workspaceId: 1,
      args: { date: "2026-01-01", amount: -1, description: "d", accountId: 1 },
      scopes: ["write"],
    };
    expect(checkWriteCall(call, token, [1], {})).toContain("disabled");
    expect(
      checkWriteCall(call, { ...token, revokedAt: "x" }, [1], { PENNY_MCP_WRITE: "1" }),
    ).toContain("revoked");
    expect(
      checkWriteCall(call, { ...token, scopes: ["read"] }, [1], { PENNY_MCP_WRITE: "1" }),
    ).toContain("scope");
    expect(checkWriteCall(call, token, [], { PENNY_MCP_WRITE: "1" })).toContain("workspace");
    expect(mcpWriteEnabled({ PENNY_MCP_WRITE: "1" })).toBe(true);
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-01-01",
        amount: 0,
        description: "d",
        accountId: 1,
      }),
    ).toContain("amount");
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-01-01",
        amount: 1,
        description: "",
        accountId: 1,
      }),
    ).toContain("description");
    expect(
      validateWriteArgs("add_transaction", {
        date: "2026-01-01",
        amount: 1,
        description: "d",
        accountId: "x",
      }),
    ).toContain("accountId");
    expect(validateWriteArgs("set_budget", { categoryId: 1, amount: 0 })).toBeNull();
    expect(validateWriteArgs("set_budget", { categoryId: "x", amount: 1 })).toContain("categoryId");
    expect(validateWriteArgs("create_goal", { name: "", amount: 1 })).toContain("name");
    expect(validateWriteArgs("add_holding", { symbol: "", quantity: 1 })).toContain("symbol");
    expect(validateWriteArgs("tag_transaction", { transactionId: 1, tags: ["a"] })).toBeNull();
    expect(validateWriteArgs("tag_transaction", { transactionId: "x", tags: ["a"] })).toContain(
      "transactionId",
    );
    const draft = draftWrite(
      { ...call, tool: "set_budget", args: { categoryId: 1, amount: 1 } },
      "L",
      "2026-12-08T00:00:00Z",
    );
    expect(decideDraft(draft.draft, "approved", "D", "2026-12-08T00:01:00Z").audit.action).toBe(
      "approve",
    );
  });
});

describe("corporate and equity deeper branches", () => {
  it("uses fee as withholding, handles zero positions and split ratios", () => {
    const position = holdingFromEvents([
      { id: 1, date: "2026-01-01", kind: "dividend", quantity: 1, price: 100, fee: 10 },
      { id: 2, date: "2026-01-02", kind: "dividend", quantity: 1, price: 50, fee: 100 },
      { id: 3, date: "2026-01-03", kind: "split", quantity: -1, price: 0, fee: 0 },
      { id: 4, date: "2026-01-04", kind: "sell", quantity: 1, price: 10, fee: 0 },
    ]);
    expect(position.dividendTax).toBe(60);
    expect(position.quantity).toBe(0);
    expect(splitAdjustedBasis(0, 0, 0)).toEqual({ quantity: 0, costBasis: 0, costPerUnit: 0 });
    expect(totalReturn({ ...position, costBasis: 100 }, 50).unrealized).toBe(-50);
    expect(
      parseHoldingEvent({ date: "2026-01-01", kind: "dividend", price: 1, taxWithheld: 2 }),
    ).toMatchObject({
      taxWithheld: 2,
    });
    expect(parseHoldingEvent({ date: "2026-01-01", kind: "split", quantity: "x" })).toContain(
      "quantity",
    );
  });

  it("covers vesting clamps, option strike and parse limits", () => {
    const grant = {
      id: "g",
      kind: "option" as const,
      company: "A",
      symbol: null,
      currency: "USD",
      grantDate: "2026-01-31",
      totalUnits: 3,
      vestingMonths: 3,
      strike: 5,
      price: 10,
    };
    expect(vestingSchedule({ ...grant, cliffMonths: 0 })).toHaveLength(3);
    expect(grantPosition({ ...grant, price: null }, "2027-01-01").value).toBeNull();
    expect(grantPosition(grant, "2026-02-01").nextVest?.date).toBe("2026-02-28");
    expect(esppValue({ units: 1, marketPrice: 10, discountPct: 0 }).discountValue).toBe(0);
    expect(concentration(10, 0)).toEqual({ share: 0, level: "low" });
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: "A",
        grantDate: "2026-01-01",
        totalUnits: 1,
        vestingMonths: 1,
        price: -1,
      }),
    ).toContain("price");
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: "A",
        grantDate: "2026-01-01",
        totalUnits: 1,
        vestingMonths: 1,
        discountPct: 101,
      }),
    ).toContain("discount");
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: "A",
        grantDate: "bad",
        totalUnits: 1,
        vestingMonths: 1,
      }),
    ).toContain("grantDate");
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: "A",
        grantDate: "2026-01-01",
        totalUnits: 0,
        vestingMonths: 1,
      }),
    ).toContain("totalUnits");
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: "A",
        grantDate: "2026-01-01",
        totalUnits: 1,
        vestingMonths: 0,
      }),
    ).toContain("vestingMonths");
  });
});

describe("budget and calendar deeper branches", () => {
  it("handles safe-to-spend edges, rollover and alert states", () => {
    expect(safeToSpend({ budget: 0, spent: 0, daysLeft: 0 }).status).toBe("tight");
    expect(safeToSpend({ budget: 100, spent: 95, daysLeft: 2 }).status).toBe("tight");
    expect(rolloverBalance({ budget: 0, spent: 0, rule: "all" })).toBe(0);
    expect(
      overspendAlert({
        category: "X",
        budget: 0,
        spent: 10,
        now: new Date("2026-12-08T12:00:00"),
        quietStart: "22:00",
        quietEnd: "07:00",
      }).level,
    ).toBe("none");
    expect(sinkingFund({ target: 0, months: 0 }).monthly).toBe(0);
    expect(paceWarning({ spent: 0, budget: 0, dayOfPeriod: 0, daysInPeriod: 0 })).toMatchObject({
      pacePct: 0,
      warning: false,
    });
  });

  it("builds multiple weeks and level buckets", () => {
    const heat = calendarHeatmap(
      [
        {
          id: "1",
          date: "2026-01-01",
          title: "a",
          kind: "bill",
          source: "s",
          amount: 100,
          confidence: 1,
          asOf: "x",
        },
        {
          id: "2",
          date: "2026-01-02",
          title: "a",
          kind: "bill",
          source: "s",
          amount: 10,
          confidence: 1,
          asOf: "x",
        },
        {
          id: "3",
          date: "2026-01-03",
          title: "a",
          kind: "bill",
          source: "s",
          amount: 1,
          confidence: 1,
          asOf: "x",
        },
        {
          id: "4",
          date: "2026-01-04",
          title: "a",
          kind: "bill",
          source: "s",
          amount: 1,
          confidence: 1,
          asOf: "x",
        },
      ],
      "2026-01-01",
      "2026-01-10",
    );
    expect(heat.cells.filter((cell) => cell.level > 0)).toHaveLength(4);
    expect(heatmapWeeks(heat.cells).length).toBeGreaterThan(1);
    expect(heatmapSummary(heat).activeDays).toBe(4);
  });
});
