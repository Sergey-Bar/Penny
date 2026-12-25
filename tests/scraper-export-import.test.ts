import { describe, expect, it } from "vitest";
import {
  APP_IMPORT_PRESETS,
  appPreset,
  readAppCsv,
  resolveColumns,
} from "@/lib/import/app-presets";
import { jsonRecordsToRows, readImportSource } from "@/lib/import/read";
import { chromiumBypassList, chromiumProxyArgs } from "@/server/scrapers/proxy";

const CASPION_CSV = [
  "\uFEFFdate,description,chargedAmount,memo,category,accountNumber,installments,originalAmount,originalCurrency,processedDate,identifier,hash,status,type",
  "2026-06-15T00:00:00.000Z,Supermarket,-42.5,,Groceries,1234,2 / 12,-42.5,ILS,2026-06-18T00:00:00.000Z,998877,hash-one,completed,installments",
  "2026-06-16T00:00:00.000Z,Salary,12000,,Salary,1234,,12000,ILS,2026-06-16T00:00:00.000Z,998878,hash-two,completed,normal",
].join("\n");

const CASPION_JSON = JSON.stringify([
  {
    date: "2026-06-15T00:00:00.000Z",
    description: "Supermarket",
    chargedAmount: -42.5,
    memo: "weekly shop",
    category: "Groceries",
    accountNumber: "1234",
    installments: { number: 2, total: 12 },
    originalAmount: -42.5,
    originalCurrency: "ILS",
    processedDate: "2026-06-18T00:00:00.000Z",
    identifier: 998877,
    hash: "hash-one",
    status: "completed",
    type: "installments",
  },
  {
    date: "2026-06-16T00:00:00.000Z",
    description: "Salary",
    chargedAmount: 12000,
    accountNumber: "1234",
  },
]);

describe("bank scraper export preset (CSV and JSON)", () => {
  it("is listed as a format without a competitor name in the product copy", () => {
    const presets = APP_IMPORT_PRESETS;
    expect(presets.some((preset) => preset.id === "scraper-csv")).toBe(true);
    for (const preset of presets) {
      expect(preset.label.toLowerCase()).not.toContain("caspion");
    }
  });

  it("reads the columns of a scraper CSV", () => {
    const preset = appPreset("scraper-csv")!;
    const columns = resolveColumns(preset, [
      "date",
      "description",
      "chargedAmount",
      "memo",
      "category",
      "accountNumber",
    ]);
    expect(columns).toMatchObject({
      date: 0,
      description: 1,
      amount: 2,
      memo: 3,
      category: 4,
      account: 5,
    });
    const result = readAppCsv(CASPION_CSV, preset);
    expect(result.skipped).toBe(0);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      date: "2026-06-15",
      description: "Supermarket",
      amount: -42.5,
      category: "Groceries",
      account: "1234",
    });
    expect(result.rows[1].amount).toBe(12000);
  });

  it("converts a scraper JSON array into rows the same preset maps", async () => {
    const table = jsonRecordsToRows(JSON.parse(CASPION_JSON));
    expect(table?.[0]).toEqual(
      expect.arrayContaining([
        "date",
        "description",
        "chargedAmount",
        "memo",
        "category",
        "accountNumber",
        "Installment Number",
        "Installments",
      ]),
    );
    const installmentColumn = table?.[0].indexOf("Installment Number") ?? -1;
    expect(installmentColumn).toBeGreaterThan(-1);
    expect(table?.[1][installmentColumn]).toBe("2");
    expect(table?.[1][table![0].indexOf("Installments")]).toBe("12");

    const read = await readImportSource({
      bytes: new TextEncoder().encode(CASPION_JSON),
      name: "export.json",
    });
    expect(read.format).toBe("csv");
    const rows = read.sheets[0].rows;
    expect(rows[0]).toContain("chargedAmount");
    const preset = appPreset("scraper-csv")!;
    expect(resolveColumns(preset, rows[0])).toMatchObject({ date: 0, description: 1 });
  });

  it("accepts a top-level transactions object and rejects non-record JSON", () => {
    const wrapped = jsonRecordsToRows({
      transactions: [{ date: "2026-06-15", chargedAmount: -5 }],
    });
    expect(wrapped).toEqual([
      ["date", "chargedAmount"],
      ["2026-06-15", "-5"],
    ]);
    const proto = jsonRecordsToRows(
      JSON.parse('[{"__proto__":"x","date":"2026-06-15"}]') as unknown,
    );
    expect(proto).toEqual([
      ["__proto__", "date"],
      ["x", "2026-06-15"],
    ]);
    expect(jsonRecordsToRows([])).toBeNull();
    expect(jsonRecordsToRows([1, 2, 3])).toBeNull();
    expect(jsonRecordsToRows("not json")).toBeNull();
    const invalid = jsonRecordsToRows([
      { date: "2026-06-15", installments: { number: true, total: null } },
    ]);
    expect(invalid).toEqual([
      ["date", "installments"],
      ["2026-06-15", '{"number":true,"total":null}'],
    ]);
  });
});

describe("scraper proxy environment", () => {
  it("passes HTTPS_PROXY and converts NO_PROXY into a Chromium bypass list", () => {
    const args = chromiumProxyArgs({
      HTTPS_PROXY: "http://proxy.local:8080",
      NO_PROXY: "localhost,127.0.0.1,.internal.example,example.com,*.wild.example:443",
    } as unknown as NodeJS.ProcessEnv);
    expect(args[0]).toBe("--proxy-server=http://proxy.local:8080");
    expect(args[1]).toBe(
      "--proxy-bypass-list=localhost;127.0.0.1;.internal.example;example.com;*.example.com;*.wild.example",
    );
  });

  it("supports lowercase variables, HTTP_PROXY fallback and a star bypass", () => {
    expect(
      chromiumProxyArgs({
        https_proxy: "http://lower:3128",
        no_proxy: "*",
      } as unknown as NodeJS.ProcessEnv),
    ).toEqual(["--proxy-server=http://lower:3128", "--proxy-bypass-list=*"]);
    expect(
      chromiumProxyArgs({ HTTP_PROXY: "http://plain:8080" } as unknown as NodeJS.ProcessEnv),
    ).toEqual(["--proxy-server=http://plain:8080"]);
    expect(chromiumProxyArgs({} as unknown as NodeJS.ProcessEnv)).toEqual([]);
    expect(chromiumBypassList(" , ")).toBeNull();
  });
});
