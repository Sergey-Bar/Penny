import { describe, expect, it } from "vitest";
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
  HAR_HABITUACH_REGISTRY_URL,
  matchRegistryPolicy,
  parseHarHaBituachCsv,
  parseHarHaBituachJson,
  registryImportPlan,
  toInsurancePolicy,
} from "@/lib/har-habituach";

const YNAB = [
  "Date,Payee,Amount,Category,Account",
  "12/01/2026,Coffee,-12.50,Food,Checking",
  '12/02/2026,"Salary, Acme",15000.00,Income,Checking',
  "not-a-date,Broken,-1,Food,Checking",
].join("\n");

describe("app import presets", () => {
  it("ships six formats with a column map", () => {
    expect(APP_IMPORT_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(appPreset("ynab")?.kind).toBe("app");
    expect(appPreset("missing")).toBeNull();
  });

  it("reads a register CSV with US dates, quoted descriptions and signed amounts", () => {
    const preset = appPreset("ynab")!;
    const result = readAppCsv(YNAB, preset);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      date: "2026-12-01",
      description: "Coffee",
      amount: -12.5,
      category: "Food",
    });
    expect(result.rows[1]).toMatchObject({
      date: "2026-12-02",
      description: "Salary, Acme",
      amount: 15_000,
    });
    expect(result.skipped).toBe(1);
  });

  it("reads an inflow/outflow file and Hebrew headers", () => {
    const ynab = [
      "Date,Payee,Outflow,Inflow,Category",
      "01/31/2026,Rent,4000,,Housing",
      "01/31/2026,Refund,,200,Income",
    ].join("\n");
    const rows = readAppCsv(ynab, appPreset("ynab")!).rows;
    expect(rows.map((row) => row.amount)).toEqual([-4000, 200]);

    const israeli = ["תאריך,תיאור,סכום,קטגוריה", "31/01/2026,סופר,-250.50,מזון"].join("\n");
    const he = readAppCsv(israeli, appPreset("israeli-template")!).rows;
    expect(he[0]).toMatchObject({ date: "2026-01-31", amount: -250.5, category: "מזון" });
    expect(
      resolveColumns(appPreset("israeli-template")!, ["תאריך", "תיאור", "סכום"]),
    ).toMatchObject({
      date: 0,
      description: 1,
      amount: 2,
    });
  });

  it("remembers a category mapping and re-imports with zero new rows", () => {
    const source = appPreset("ynab")!;
    const result = readAppCsv(YNAB, source);
    const mapping = rememberCategoryMapping(
      null,
      "ynab",
      { Food: "Groceries", Income: "Salary" },
      "2026-12-08",
    );
    const mapped = applyCategoryMapping(result.rows, mapping);
    expect(mapped.map((row) => row.mappedCategory)).toEqual(["Groceries", "Salary"]);

    const existing = new Set(result.rows.map((row) => fingerprint(row)));
    const counts = dryRunCounts(result.rows, existing, result.skipped, mapping);
    expect(counts).toEqual({ new: 0, duplicate: 2, skipped: 1, unmapped: 0 });
    expect(rememberCategoryMapping(mapping, "ynab", { Food: "" }, "2026-12-09").map).toEqual({
      Income: "Salary",
    });
  });
});

describe("Har HaBituach registry import", () => {
  const CSV = [
    "insurer,type,policy_number,premium,start_date,end_date,insured,coverage",
    "Harel,health,12345678,120,2026-01-01,2026-12-31,Dana,1000000",
    "Harel,life,22223333,85,2025-06-01,,Dana,500000",
    "Migdal,car,33334444,210,2026-02-01,2027-01-31,Dan,",
    "Clal,long_term_care,44445555,300,2024-01-01,,Dana,",
    "Ayalon,home,55556666,55.5,2026-03-01,2027-02-28,,750000",
  ].join("\n");

  it("imports five policy types and masks every policy number", () => {
    const policies = parseHarHaBituachCsv(CSV);
    if (typeof policies === "string") throw new Error(policies);
    expect(policies).toHaveLength(5);
    expect(policies.map((policy) => policy.kind)).toEqual([
      "health",
      "life",
      "car",
      "long_term_care",
      "home",
    ]);
    expect(policies[0]).toMatchObject({
      insurer: "Harel",
      premium: 120,
      maskedPolicyNumber: "····5678",
    });
    const stored = toInsurancePolicy(policies[0]);
    expect(stored.policyNumber).toBe("····5678");
    expect(stored.notes).toContain(HAR_HABITUACH_REGISTRY_URL);
  });

  it("reads Hebrew JSON and rejects unusable rows", () => {
    const policies = parseHarHaBituachJson({
      policies: [
        {
          מבטח: "הראל",
          "סוג ביטוח": "ביטוח חיים",
          "מספר פוליסה": "99998888",
          פרמיה: "87.5",
          "תאריך התחלה": "2026-01-01",
        },
      ],
    });
    if (typeof policies === "string") throw new Error(policies);
    expect(policies[0]).toMatchObject({ insurer: "הראל", kind: "life", premium: 87.5 });
    expect(parseHarHaBituachJson({ policies: [{ insurer: "" }] })).toContain("no usable");
    expect(parseHarHaBituachJson(null)).toContain("expected");
  });

  it("matches an existing policy and never duplicates it on re-import", () => {
    const incoming = parseHarHaBituachCsv(CSV);
    if (typeof incoming === "string") throw new Error(incoming);
    const existing = [
      { id: 7, provider: "Harel", policyNumber: "····5678" },
      { id: 8, provider: "Migdal", policyNumber: null },
    ];
    expect(matchRegistryPolicy(incoming[0], existing)).toEqual({ id: 7, action: "update" });
    expect(matchRegistryPolicy(incoming[2], existing)).toEqual({ id: null, action: "create" });
    const plan = registryImportPlan(incoming, existing);
    expect(plan.creates).toHaveLength(4);
    expect(plan.updates).toHaveLength(1);
    expect(plan.rows.filter((row) => row.action === "update")).toHaveLength(1);
  });
});
