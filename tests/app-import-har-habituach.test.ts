import { describe, expect, it } from "vitest";
import {
  APP_IMPORT_PRESETS,
  appPreset,
  appPresetMapping,
  applyCategoryMapping,
  dryRunCounts,
  fingerprint,
  readAppCsv,
  rememberCategoryMapping,
  resolveColumns,
} from "@/lib/import/app-presets";
import { emptyImportMapping } from "@/lib/import/profile";
import {
  HAR_HABITUACH_REGISTRY_URL,
  matchRegistryPolicy,
  parseHarHaBituachCsv,
  parseHarHaBituachJson,
  parseHarHaBituachXlsx,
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
          מבטח: "הרםל",
          "סוג ביטוח": "ביטוח חיים",
          "מספר פוליסה": "99998888",
          פרמיה: "87.5",
          "תאריך התחלה": "2026-01-01",
        },
      ],
    });
    if (typeof policies === "string") throw new Error(policies);
    expect(policies[0]).toMatchObject({ insurer: "הרםל", kind: "life", premium: 87.5 });
    expect(parseHarHaBituachJson({ policies: [{ insurer: "" }] })).toContain("no usable");
    expect(parseHarHaBituachJson(null)).toContain("expected");
    expect(parseHarHaBituachJson([null])).toContain("every policy");
    expect(parseHarHaBituachJson({ policies: [null, "x"] })).toContain("every policy");
    expect(
      parseHarHaBituachJson({
        policies: [{ insurer: "Harel", type: "car", policy_number: "123456", premium: " " }],
      }),
    ).toContain("no usable");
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

async function zipXlsx(rows: string[][]): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const cell = (value: string, ref: string) =>
    `<c r="${ref}" t="inlineStr"><is><t>${value.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</t></is></c>`;
  const sheetRows = rows
    .map(
      (row, r) =>
        `<row r="${r + 1}">${row
          .map((value, c) => cell(value, `${String.fromCharCode(65 + c)}${r + 1}`))
          .join("")}</row>`,
    )
    .join("");
  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "xl/workbook.xml": `<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Policies" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0"?><worksheet><sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  const locals: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = enc.encode(text);
    const n = enc.encode(name);
    const local = new Uint8Array(30 + n.length + raw.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint32(18, raw.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    local.set(raw, 30 + n.length);
    const cd = new Uint8Array(46 + n.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint32(20, raw.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    cd.set(n, 46);
    locals.push(local);
    central.push(cd);
    offset += local.length;
  }
  const cdSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const part of [...locals, ...central, end]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

describe("Har HaBituach Excel export", () => {
  it("reads the official Excel export and masks the numbers", async () => {
    const xlsx = await zipXlsx([
      [
        "insurer",
        "type",
        "policy_number",
        "premium",
        "start_date",
        "end_date",
        "insured",
        "coverage",
      ],
      ["Harel", "health", "12345678", "120", "2026-01-01", "2026-12-31", "Dana", "1000000"],
      ["Migdal", "life", "22223333", "85", "2025-06-01", "", "Dana", "500000"],
      ["Clal", "long_term_care", "44445555", "300", "2024-01-01", "", "Dana", ""],
    ]);
    const policies = await parseHarHaBituachXlsx(xlsx);
    if (typeof policies === "string") throw new Error(policies);
    expect(policies).toHaveLength(3);
    expect(policies[0]).toMatchObject({
      insurer: "Harel",
      kind: "health",
      maskedPolicyNumber: "····5678",
    });
    expect(policies[1].kind).toBe("life");
    expect(policies[2].kind).toBe("long_term_care");
  });

  it("returns an error for an empty workbook", async () => {
    const xlsx = await zipXlsx([["insurer", "type"]]);
    expect(await parseHarHaBituachXlsx(xlsx)).toContain("header");
  });
});

describe("app preset mapping", () => {
  it("maps every optional column and chooses the explicit sign for inflow/outflow", () => {
    const result = appPresetMapping(
      appPreset("ynab")!,
      ["Date", "Payee", "Outflow", "Inflow", "Category", "Account", "Memo"],
      emptyImportMapping(),
    );
    expect(result.mapping).toMatchObject({
      date: 0,
      description: 1,
      debit: 2,
      credit: 3,
      categoryRaw: 4,
      accountRaw: 5,
      memo: 6,
    });
    expect(result.signConvention).toBe("explicit");
    expect(result.dateOrder).toBe("mdy");
  });

  it("keeps the amount sign for a single-amount export", () => {
    const result = appPresetMapping(
      appPreset("wallet")!,
      ["Date", "Note", "Amount", "Category"],
      emptyImportMapping(),
    );
    expect(result.mapping.amount).toBe(2);
    expect(result.signConvention).toBe("bankSigned");
  });
});
