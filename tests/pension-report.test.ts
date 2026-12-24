import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { importPensionReport, listPensionReports } from "@/server/pension/report";
import {
  isReportDate,
  parsePensionReport,
  reportAssetKey,
  reportAssetName,
  reportAssetType,
  reportDetails,
  studyFundLiquidityDate,
} from "@/lib/pension-report";

const example = () =>
  JSON.parse(readFileSync("public/pension-report.example.json", "utf8")) as Draft;
interface Draft {
  asOf: string;
  member?: string;
  summary: Record<string, unknown>;
  products: Record<string, unknown>[];
  insurance: Record<string, unknown>[];
  agent?: Record<string, unknown> | null;
  issuedAt?: string;
}
const edit = (change: (report: Draft) => void) => {
  const report = example();
  change(report);
  return report;
};
const parsed = () => {
  const report = parsePensionReport(example());
  if (typeof report === "string") throw new Error(report);
  return report;
};

describe("pension report parsing", () => {
  it("reads the example report: products, fees, tracks and insurance", () => {
    const report = parsed();
    expect(report.asOf).toBe("2026-06-30");
    expect(report.totalSavings).toBe(412000);
    expect(report.products).toHaveLength(2);
    expect(report.insurance).toHaveLength(1);

    const pension = report.products[0];
    expect(pension).toMatchObject({
      type: "pension",
      name: "מגדל מקפת אישית",
      provider: "מגדל",
      policyNumber: "000111222",
      balance: 310000,
      feeDeposit: 1.5,
      feeBalance: 0.15,
      status: "active",
      regularDeposit: 2900,
      expectedAnnuity: 2100,
    });
    expect(pension.tracks[0].returns).toHaveLength(7);
    expect(pension.components).toEqual({ pitzuyim: 98000, tagmulim: 212000, capital: 0 });

    expect(report.insurance[0]).toMatchObject({
      kind: "life",
      provider: "הראל",
      premium: 85,
      coverage: 1000000,
    });
  });

  it("maps a product to an asset: type, name with the number's tail, and the marker in the note", () => {
    const [pension, study] = parsed().products;
    expect(reportAssetType(pension)).toBe("pension");
    expect(reportAssetType(study)).toBe("study_fund");
    expect(reportAssetName(pension)).toBe('מגדל מקפת אישית — חברת אלפא בע"מ ···1222');
    expect(reportAssetKey(pension)).toBe("pension-report:מגדל:000111222:pension:מגדל מקפת אישית");
    expect(reportDetails(pension, "2026-06-30")).toMatchObject({
      reportAsOf: "2026-06-30",
      expectedAnnuity: 2100,
      status: "active",
    });
  });

  it("keeps an optional liquidity date and points the details at the member and report", () => {
    const report = parsePensionReport(
      edit((r) => {
        r.member = "Dana";
        r.products[0].liquidityDate = "2032-06-30";
      }),
    );
    if (typeof report === "string") throw new Error(report);
    expect(report.products[0].liquidityDate).toBe("2032-06-30");
    expect(reportDetails(report.products[0], report.asOf, report.member, 9)).toMatchObject({
      member: "Dana",
      reportId: 9,
      liquidityDate: "2032-06-30",
      regularDeposit: 2_900,
    });
  });

  it("uses a report product's liquidity date or six years from its first deposit", () => {
    const study = parsed().products[1];
    expect(studyFundLiquidityDate(study)).toBe("2025-01-01");
    expect(studyFundLiquidityDate({ ...study, liquidityDate: "2030-04-01" })).toBe("2030-04-01");
    expect(studyFundLiquidityDate(parsed().products[0])).toBeNull();
  });

  it("refuses a report whose products do not add up to its own total", () => {
    const err = parsePensionReport(
      edit((r) => {
        r.summary.totalSavings = 500000;
      }),
    );
    expect(err).toContain("add up to 412000");
  });

  it("requires a real date, a total and the product essentials", () => {
    expect(
      parsePensionReport(
        edit((r) => {
          r.asOf = "2026-02-30";
        }),
      ),
    ).toContain("asOf");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.summary.totalSavings;
        }),
      ),
    ).toContain("totalSavings");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.products[0].balance;
        }),
      ),
    ).toContain("balance");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products[0].type = "bitcoin";
        }),
      ),
    ).toContain("type must be");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products[0].feeBalance = 40;
        }),
      ),
    ).toContain("feeBalance");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products[0].balance = true as unknown as number;
        }),
      ),
    ).toContain("balance");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products[0].feeDeposit = " " as unknown as number;
        }),
      ),
    ).toContain("feeDeposit");
    expect(parsePensionReport([])).toContain("JSON object");
  });

  it("rejects two products that would land on the same asset", () => {
    const err = parsePensionReport(
      edit((r) => {
        r.products[1] = { ...r.products[0], balance: 0 };
        r.summary.totalSavings = 310000;
      }),
    );
    expect(typeof err).toBe("string");
    if (typeof err === "string") expect(err).toContain("two products");
  });

  it("turns a yearly or quarterly premium into a monthly one, and an unknown kind into other", () => {
    const yearly = parsePensionReport(
      edit((r) => {
        r.insurance[0].premium = 1200;
        r.insurance[0].premiumFrequency = "yearly";
        r.insurance[0].type = "weird";
      }),
    );
    expect(typeof yearly).not.toBe("string");
    if (typeof yearly !== "string")
      expect(yearly.insurance[0]).toMatchObject({ premium: 100, kind: "other" });

    const quarterly = parsePensionReport(
      edit((r) => {
        r.insurance[0].premium = 300;
        r.insurance[0].premiumFrequency = "quarterly";
      }),
    );
    if (typeof quarterly !== "string") expect(quarterly.insurance[0].premium).toBe(100);
    else throw new Error(quarterly);
  });

  it("knows a calendar day from a date-shaped string", () => {
    expect(isReportDate("2026-06-30")).toBe(true);
    expect(isReportDate("2026-02-30")).toBe(false);
    expect(isReportDate("30/06/2026")).toBe(false);
    expect(isReportDate(20260630)).toBe(false);
  });

  it("keeps optional product details, numeric policy numbers and parsed tracks", () => {
    const report = parsePensionReport(
      edit((r) => {
        r.products[0].policyNumber = 123456789;
        delete r.products[0].feeDeposit;
        r.products[0].joinDate = "not-a-date";
        r.products[0].tracks = [
          { name: "   " },
          { name: "Track A", share: "10", balance: "5000", returns: ["1.5", "bad"] },
          { name: "Track B", returns: "nope" },
        ];
        delete r.products[0].components;
        r.products[0].coverageCost = null;
        r.products[0].coverages = [{ name: "" }, { name: "Disability", pct: "75", monthly: "100" }];
        r.products[0].expectedAnnuity = "2100";
        r.products[0].insuredSalary = "";
      }),
    );
    if (typeof report === "string") throw new Error(report);

    const product = report.products[0];
    expect(product.policyNumber).toBe("123456789");
    expect(product.feeDeposit).toBeNull();
    expect(product.joinDate).toBeNull();
    expect(product.tracks).toHaveLength(2);
    expect(product.tracks[0]).toMatchObject({
      name: "Track A",
      share: 10,
      balance: 5000,
      returns: [1.5, null],
    });
    expect(product.tracks[1].returns).toEqual([]);
    expect(product.components).toBeNull();
    expect(product.coverageCost).toBeNull();
    expect(product.coverages).toEqual([{ name: "Disability", pct: 75, monthly: 100 }]);
    expect(product.expectedAnnuity).toBe(2100);
    expect(product.insuredSalary).toBeNull();
  });

  it("reads agent metadata and insurance fields with their monthly premium", () => {
    const report = parsePensionReport(
      edit((r) => {
        r.summary.totalSavings = 412001.5;
        r.issuedAt = "2026-07-15";
        r.agent = { name: "  Agent  ", agency: "", phone: 123, email: "agent@example.com" };
        r.insurance[0].premium = 120;
        r.insurance[0].premiumFrequency = "annual";
        delete r.insurance[0].coverage;
        delete r.insurance[0].insurer;
        r.insurance[0].provider = "Provider";
      }),
    );
    if (typeof report === "string") throw new Error(report);

    expect(report.totalSavings).toBe(412001.5);
    expect(report.agent).toEqual({
      name: "Agent",
      agency: null,
      phone: null,
      email: "agent@example.com",
    });
    expect(report.insurance[0]).toMatchObject({
      provider: "Provider",
      premium: 10,
      coverage: null,
    });
  });

  it("falls through an empty insurer to the provider name", () => {
    const report = parsePensionReport(
      edit((r) => {
        r.insurance[0].insurer = "";
        r.insurance[0].provider = "Migdal";
      }),
    );
    if (typeof report === "string") throw new Error(report);
    expect(report.insurance[0].provider).toBe("Migdal");
  });

  it("accepts a report without insurance, agent metadata or product tracks", () => {
    const report = parsePensionReport(
      edit((r) => {
        delete (r as unknown as Record<string, unknown>).insurance;
        delete r.agent;
        delete r.issuedAt;
        r.products[1].tracks = "not a list";
      }),
    );
    if (typeof report === "string") throw new Error(report);

    expect(report.insurance).toEqual([]);
    expect(report.agent).toBeNull();
    expect(report.issuedAt).toBeNull();
    expect(report.products[1].tracks).toEqual([]);
  });

  it("refuses malformed products and insurance entries", () => {
    expect(
      parsePensionReport(
        edit((r) => {
          delete (r as unknown as Record<string, unknown>).summary;
        }),
      ),
    ).toContain("summary is required");
    expect(
      parsePensionReport(
        edit((r) => {
          (r as unknown as Record<string, unknown>).summary = [];
        }),
      ),
    ).toContain("summary is required");
    expect(
      parsePensionReport(
        edit((r) => {
          (r.products as unknown[])[0] = null;
        }),
      ),
    ).toContain("product 1 must be an object");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.products[0].name;
        }),
      ),
    ).toContain("name is required");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.products[0].provider;
        }),
      ),
    ).toContain("provider is required");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products[0].feeDeposit = 10.5;
        }),
      ),
    ).toContain("feeDeposit must be a percentage up to 10");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products = [];
        }),
      ),
    ).toContain("non-empty list");
    expect(
      parsePensionReport(
        edit((r) => {
          r.products = Array.from({ length: 201 }, () => ({ ...r.products[0] }));
        }),
      ),
    ).toContain("at most 200 products");
    expect(
      parsePensionReport(
        edit((r) => {
          (r as unknown as Record<string, unknown>).insurance = {};
        }),
      ),
    ).toContain("insurance must be a list");
    expect(
      parsePensionReport(
        edit((r) => {
          (r.insurance as unknown[])[0] = null;
        }),
      ),
    ).toContain("insurance 1 must be an object");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.insurance[0].name;
        }),
      ),
    ).toContain("name is required");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.insurance[0].insurer;
        }),
      ),
    ).toContain("insurer is required");
    expect(
      parsePensionReport(
        edit((r) => {
          delete r.insurance[0].premium;
        }),
      ),
    ).toContain("premium is required");
    expect(
      parsePensionReport(
        edit((r) => {
          r.insurance = Array.from({ length: 51 }, () => ({ ...r.insurance[0] }));
        }),
      ),
    ).toContain("at most 50 insurance policies");
  });

  it("omits the employer and number tail when there is nothing to show", () => {
    const product = parsed().products[0];

    expect(reportAssetName({ ...product, employer: null, policyNumber: "abc" })).toBe(product.name);
  });
});

describe("pension report import", () => {
  beforeEach(() => {
    holder.db = new Database(":memory:");
    runMigrations(holder.db);
    holder.db.pragma("foreign_keys = ON");
  });
  afterEach(() => holder.db.close());

  const count = (sql: string, ...args: unknown[]) =>
    (holder.db.prepare(sql).get(...args) as { n: number }).n;

  it("writes products as assets with a snapshot on the report date, and the insurance as a policy", () => {
    const result = importPensionReport(1, parsed());
    expect(result).toMatchObject({
      products: 2,
      created: 2,
      updated: 0,
      policies: 1,
      policiesCreated: 1,
    });
    expect(count("SELECT COUNT(*) AS n FROM assets")).toBe(2);
    expect(count("SELECT COUNT(*) AS n FROM asset_snapshots WHERE date = '2026-06-30'")).toBe(2);

    const asset = holder.db
      .prepare(
        "SELECT name, type, manual_value AS value, fee_balance AS fee, monthly_deposit AS deposit, liquid, note FROM assets WHERE type = 'pension'",
      )
      .get() as Record<string, unknown>;
    expect(asset).toMatchObject({
      type: "pension",
      value: 310000,
      fee: 0.15,
      deposit: 2900,
      liquid: 0,
    });
    expect(String(asset.note)).toContain("pension-report:מגדל:000111222");

    const stored = holder.db.prepare("SELECT details FROM assets WHERE type = 'pension'").get() as {
      details: string;
    };
    expect(JSON.parse(stored.details)).toMatchObject({
      member: "בן/בת זוג 1",
      reportId: result.reportId,
      reportAsOf: "2026-06-30",
    });

    const policy = holder.db
      .prepare(
        "SELECT kind, provider, monthly_premium AS premium, policy_number AS number, coverage, insured, notes FROM insurance_policies",
      )
      .get() as Record<string, unknown>;
    expect(policy).toMatchObject({
      kind: "life",
      provider: "הראל",
      premium: 85,
      number: "000555666",
      coverage: 1000000,
      insured: "בן/בת זוג 1",
    });

    expect(listPensionReports(1)).toMatchObject([
      { asOf: "2026-06-30", totalSavings: 412000, products: 2 },
    ]);
  });

  it("updates on a second import instead of duplicating, keeping what the user changed", () => {
    importPensionReport(1, parsed());
    holder.db.prepare("UPDATE assets SET name = 'הפנסיה שלי' WHERE type = 'pension'").run();
    holder.db
      .prepare("UPDATE insurance_policies SET notes = 'הערה שלי', match_pattern = 'מנורה'")
      .run();

    const next = edit((r) => {
      r.products[0].balance = 320000;
      r.summary.totalSavings = 422000;
      r.insurance[0].name = "ביטוח חיים ריסק";
      r.insurance[0].notes = "נוסח חדש";
    });
    const report = parsePensionReport(next);
    if (typeof report === "string") throw new Error(report);
    const result = importPensionReport(1, report);

    expect(result).toMatchObject({ created: 0, updated: 2, policies: 1, policiesCreated: 0 });
    expect(count("SELECT COUNT(*) AS n FROM assets")).toBe(2);
    expect(count("SELECT COUNT(*) AS n FROM asset_snapshots")).toBe(2);
    expect(count("SELECT COUNT(*) AS n FROM insurance_policies")).toBe(1);
    expect(count("SELECT COUNT(*) AS n FROM pension_reports")).toBe(1);

    const asset = holder.db
      .prepare("SELECT name, manual_value AS value FROM assets WHERE type = 'pension'")
      .get() as { name: string; value: number };
    expect(asset).toEqual({ name: "הפנסיה שלי", value: 320000 });
    const policy = holder.db
      .prepare("SELECT notes, match_pattern AS match FROM insurance_policies")
      .get() as { notes: string; match: string };
    expect(policy).toEqual({ notes: "הערה שלי", match: "מנורה" });
  });

  it("keeps a product's deposit out when the report marks it inactive", () => {
    const report = parsePensionReport(
      edit((r) => {
        r.products[1].status = "inactive";
        r.products[1].regularDeposit = 1500;
      }),
    );
    if (typeof report === "string") throw new Error(report);
    importPensionReport(1, report);
    const study = holder.db
      .prepare("SELECT monthly_deposit AS deposit FROM assets WHERE type = 'study_fund'")
      .get() as { deposit: number | null };
    expect(study.deposit).toBeNull();
  });

  it("stores null agent fields and no insured when the report has no member or agent", () => {
    const report = parsePensionReport(
      edit((r) => {
        delete r.agent;
        (r as unknown as Record<string, unknown>).member = "";
      }),
    );
    if (typeof report === "string") throw new Error(report);

    importPensionReport(1, report);
    const policy = holder.db
      .prepare(
        "SELECT agent_name AS agentName, agent_phone AS agentPhone, insured FROM insurance_policies",
      )
      .get();
    expect(policy).toEqual({ agentName: null, agentPhone: null, insured: null });
  });

  it("fills coverage on an existing policy that had none", () => {
    importPensionReport(1, parsed());
    holder.db.prepare("UPDATE insurance_policies SET coverage = NULL").run();

    const report = parsePensionReport(
      edit((r) => {
        r.insurance[0].coverage = 777777;
      }),
    );
    if (typeof report === "string") throw new Error(report);
    importPensionReport(1, report);

    expect(count("SELECT COUNT(*) AS n FROM insurance_policies")).toBe(1);
    const policy = holder.db.prepare("SELECT coverage FROM insurance_policies").get() as {
      coverage: number;
    };
    expect(policy.coverage).toBe(777777);
  });
});
