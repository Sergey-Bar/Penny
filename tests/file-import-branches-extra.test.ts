import { beforeEach, describe, expect, it, vi } from "vitest";

const csv = vi.hoisted(() => ({
  sniffFileKind: vi.fn(),
  decodeStatementText: vi.fn(),
}));
const xlsx = vi.hoisted(() => ({ readXlsx: vi.fn() }));

vi.mock("@/lib/csv", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/csv")>();
  return { ...actual, ...csv };
});

vi.mock("@/lib/xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/xlsx")>();
  return { ...actual, ...xlsx };
});

import {
  IMPORT_EXTS,
  IMPORT_FORMATS,
  buildImportRows,
  detectDateOrder,
  fallbackHeaderRow,
  findHeaderRow,
  guessColumns,
  headerFingerprint,
  inferPositiveIsExpense,
  markDuplicates,
  parseHtmlTable,
  parseImportDate,
  readStatementTable,
  scanAmounts,
  statementRows,
  type ImportMap,
} from "@/lib/file-import";

const map = (patch: Partial<ImportMap> = {}): ImportMap => ({
  date: 0,
  description: 1,
  amount: 2,
  debit: null,
  credit: null,
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  csv.sniffFileKind.mockReturnValue("text");
  csv.decodeStatementText.mockReturnValue("");
});

describe("header detection and mapping edges", () => {
  it("ignores rows with fewer than two known headings and looks only at the first 30", () => {
    expect(findHeaderRow([["Date"], ["Date", "Description"]])).toBe(1);
    const late = Array.from({ length: 30 }, () => ["x", "y"]);
    late.push(["Date", "Description"]);
    expect(findHeaderRow(late)).toBe(-1);
  });

  it("prefers an exact keyword over a looser match and never reuses a column", () => {
    expect(guessColumns(["Transaction Date", "Description", "Amount", "Amount again"])).toEqual({
      date: 0,
      description: 1,
      amount: 2,
      debit: null,
      credit: null,
    });
  });

  it("does not map a balance column as an amount", () => {
    expect(guessColumns(["Date", "Description", "Balance"])).toEqual({
      date: 0,
      description: 1,
      amount: null,
      debit: null,
      credit: null,
    });
    expect(guessColumns(["תאריך", "תיאור", 'יתרה בש"ח'])).toEqual({
      date: 0,
      description: 1,
      amount: null,
      debit: null,
      credit: null,
    });
  });

  it("drops a single amount column when it aliases debit/credit", () => {
    expect(guessColumns(["Date", "Description", "חובה", "זכות"])).toEqual({
      date: 0,
      description: 1,
      amount: null,
      debit: 2,
      credit: 3,
    });
  });

  it("evaluates the amount/debit/credit overlap condition", () => {
    expect(guessColumns(["Date", "Description", "Amount", "Debit", "Credit"])).toEqual({
      date: 0,
      description: 1,
      amount: 2,
      debit: 3,
      credit: 4,
    });
  });

  it("returns an all-null map for a row with no headings", () => {
    expect(guessColumns(["x", "y"])).toEqual({
      date: null,
      description: null,
      amount: null,
      debit: null,
      credit: null,
    });
  });
});

describe("headerFingerprint", () => {
  it("ignores case, spacing, direction marks and trailing blanks", () => {
    expect(headerFingerprint(["  Date ", "\u200fDescription\u200e", "", ""])).toBe(
      "date|description",
    );
    expect(headerFingerprint(["", "  "])).toBe("");
    expect(headerFingerprint(["A  B", "C"])).toBe("a b|c");
  });
});

describe("parseImportDate edges", () => {
  it("reads fractional Excel serials and rejects out-of-range ones", () => {
    expect(parseImportDate("45292.75")).toBe("2024-01-01");
    expect(parseImportDate("19999")).toBeNull();
    expect(parseImportDate("80001")).toBeNull();
  });

  it("supports two-digit years and month-first order", () => {
    expect(parseImportDate("1/2/24", "mdy")).toBe("2024-01-02");
    expect(parseImportDate("1-2-2024", "dmy")).toBe("2024-02-01");
    expect(parseImportDate("1.2.2024", "mdy")).toBe("2024-01-02");
  });

  it("rejects impossible dates and trailing junk that is not a date", () => {
    expect(parseImportDate("2024-02-30")).toBeNull();
    expect(parseImportDate("31/13/2024")).toBeNull();
    expect(parseImportDate("nope")).toBeNull();
    expect(parseImportDate(undefined)).toBeNull();
  });
});

describe("detectDateOrder", () => {
  it("uses values above 12 in either position", () => {
    expect(detectDateOrder(["13/01/2024", "01/02/2024"])).toBe("dmy");
    expect(detectDateOrder(["01/13/2024", "02/01/2024"])).toBe("mdy");
    expect(detectDateOrder(["01/01/2024", "02/03/2024"])).toBe("dmy");
    expect(detectDateOrder(["not a date"])).toBe("dmy");
  });

  it("ignores equal day/month values", () => {
    expect(detectDateOrder(["05/05/2024"])).toBe("dmy");
  });
});

describe("amount scanning and sign inference", () => {
  it("prefers the amount column and skips blanks and zeros", () => {
    expect(
      scanAmounts(
        [
          ["1", "x", "10"],
          ["2", "y", "0"],
          ["3", "z", ""],
        ],
        map(),
      ),
    ).toEqual([10]);
    expect(scanAmounts([["1", "x", "10"]], map({ amount: null, debit: 2 }))).toEqual([10]);
    expect(scanAmounts([["1", "x", "10"]], map({ amount: null }))).toEqual([]);
  });

  it("reads debit before credit when no amount column exists", () => {
    expect(
      scanAmounts([["1", "x", "-5", "7"]], map({ amount: null, debit: 2, credit: 3 })),
    ).toEqual([-5]);
  });

  it("keeps a signed bank reading on a tie or empty list", () => {
    expect(inferPositiveIsExpense([1, -2])).toBe(false);
    expect(inferPositiveIsExpense([1, -2, 3])).toBe(true);
    expect(inferPositiveIsExpense([])).toBe(true);
  });
});

describe("fallbackHeaderRow", () => {
  it("finds the first row with two non-empty cells", () => {
    expect(fallbackHeaderRow([["only"], ["a", "b"], ["c", "d"]])).toBe(1);
    expect(fallbackHeaderRow([["only"]])).toBe(0);
  });
});

describe("buildImportRows edges", () => {
  it("re-maps columns at a later header and honours date order", () => {
    const body = [
      ["01/02/2024", "Coffee", "10"],
      ["Date", "Description", "Amount"],
      ["03/04/2024", "Tea", "20"],
    ];
    const out = buildImportRows(body, map(), true, "mdy");
    expect(out.rows).toEqual([
      { date: "2024-01-02", description: "Coffee", amount: -10 },
      { date: "2024-03-04", description: "Tea", amount: -20 },
    ]);
  });

  it("skips rows missing a date, description, amount, or with a zero amount", () => {
    const out = buildImportRows(
      [
        ["", "No date", "5"],
        ["01/02/2024", "  ", "5"],
        ["01/02/2024", "No amount", ""],
        ["01/02/2024", "Zero", "0"],
        ["01/02/2024", "  Coffee   Shop  ", "5"],
      ],
      map(),
      false,
    );
    expect(out.rows).toEqual([{ date: "2024-02-01", description: "Coffee Shop", amount: 5 }]);
    expect(out.skipped).toBe(4);
  });

  it("handles a missing date/description/amount map entry", () => {
    const out = buildImportRows(
      [["01/02/2024", "x", "5"]],
      { date: null, description: null, amount: null, debit: null, credit: null },
      false,
    );
    expect(out).toEqual({ rows: [], skipped: 1 });
  });

  it("handles a credit-only and a debit-only map", () => {
    const creditOnly = buildImportRows(
      [["01/02/2024", "Salary", "100"]],
      map({ amount: null, debit: null, credit: 2 }),
      false,
    );
    expect(creditOnly.rows[0].amount).toBe(100);
    const debitOnly = buildImportRows(
      [["01/02/2024", "Rent", "100"]],
      map({ amount: null, debit: 2, credit: null }),
      false,
    );
    expect(debitOnly.rows[0].amount).toBe(-100);
  });

  it("uses credits minus absolute debits, and skips both-empty rows", () => {
    const m = map({ amount: null, debit: 2, credit: 3 });
    const out = buildImportRows(
      [
        ["01/02/2024", "both", "10", "15"],
        ["01/02/2024", "debit", "-7", ""],
        ["01/02/2024", "credit", "", "8"],
        ["01/02/2024", "empty", "", ""],
      ],
      m,
      false,
    );
    expect(out.rows.map((r) => r.amount)).toEqual([5, -7, 8]);
    expect(out.skipped).toBe(1);
  });

  it("truncates a long description and normalises whitespace", () => {
    const out = buildImportRows([["01/02/2024", ` ${"a".repeat(250)} `, "5"]], map(), false);
    expect(out.rows[0].description).toHaveLength(200);
  });

  it("treats an unparsable amount as missing", () => {
    const out = buildImportRows([["01/02/2024", "x", "not money"]], map(), false);
    expect(out).toEqual({ rows: [], skipped: 1 });
  });
});

describe("markDuplicates edges", () => {
  it("uses an empty description when the stored row has none", () => {
    const out = markDuplicates(
      [{ date: "2024-01-01", description: "Coffee", amount: -5 }],
      [{ date: "2024-01-01", amount: -5 }],
    );
    expect(out[0].duplicate).toBe(false);
  });
});

describe("parseHtmlTable edges", () => {
  it("skips a self-closing row without inner content", () => {
    expect(parseHtmlTable("<table><tr/><tr><td>A</td></tr></table>")).toEqual([["A"]]);
  });

  it("treats an overflowing colspan as one column", () => {
    const rows = parseHtmlTable(`<table><tr><td colspan="${"9".repeat(400)}">A</td></tr></table>`);
    expect(rows).toEqual([["A"]]);
  });

  it("renders <br>, decodes numeric entities and strips unclosed tags", () => {
    expect(parseHtmlTable("<tr><td>A<br>B &#8362;5 <b>bold</td><td>&lt;</td></tr>")).toEqual([
      ["A B ₪5 bold", "<"],
    ]);
  });

  it("keeps out-of-range numeric entities instead of throwing", () => {
    expect(parseHtmlTable("<tr><td>&#99999999; &#xD800; &#65;</td></tr>")).toEqual([
      ["&#99999999; &#xD800; A"],
    ]);
  });

  it("treats a non-numeric colspan as one and caps a huge one", () => {
    const rows = parseHtmlTable(
      '<table><tr><td colspan="x">A</td><td colspan="99999999">B</td></tr></table>',
    );
    expect(rows[0]).toHaveLength(1001);
  });

  it("ignores empty rows and reads th cells", () => {
    expect(parseHtmlTable("<tr><th>H</th></tr><tr><td> </td></tr>")).toEqual([["H"]]);
  });

  it("returns no rows for fragments without a table row", () => {
    expect(parseHtmlTable("<p>hello</p>")).toEqual([]);
  });
});

describe("format constants", () => {
  it("exposes the supported extensions in one list", () => {
    expect(IMPORT_FORMATS.map((f) => f.ext)).toEqual([".csv", ".xlsx", ".xls"]);
    expect(IMPORT_EXTS).toEqual([".csv", ".xlsx", ".xls"]);
  });
});

describe("readStatementTable dispatch", () => {
  it("delegates an xlsx signature to the workbook reader", async () => {
    csv.sniffFileKind.mockReturnValue("xlsx");
    xlsx.readXlsx.mockResolvedValue([["a"]]);
    await expect(readStatementTable(new Uint8Array(), "x.bin")).resolves.toEqual([["a"]]);
    expect(xlsx.readXlsx).toHaveBeenCalledWith(new Uint8Array());
  });

  it("rejects PDFs and legacy XLS files", async () => {
    csv.sniffFileKind.mockReturnValue("pdf");
    await expect(readStatementTable(new Uint8Array(), "x.pdf")).rejects.toThrow("pdf");
    csv.sniffFileKind.mockReturnValue("xls");
    await expect(readStatementTable(new Uint8Array(), "x.xls")).rejects.toThrow("xlsNotSupported");
  });

  it("rejects a .xls name even when the bytes sniff as text", async () => {
    csv.decodeStatementText.mockReturnValue("a,b\n1,2");
    await expect(readStatementTable(new Uint8Array(), "X.XLS")).rejects.toThrow("xlsNotSupported");
  });

  it("parses an HTML table regardless of the file name", async () => {
    csv.decodeStatementText.mockReturnValue("<table><tr><td>Date</td></tr></table>");
    await expect(readStatementTable(new Uint8Array(), "statement.xls")).resolves.toEqual([
      ["Date"],
    ]);
  });

  it("falls back to CSV", async () => {
    csv.decodeStatementText.mockReturnValue("a,b\n1,2");
    await expect(readStatementTable(new Uint8Array(), "statement.csv")).resolves.toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("statementRows", () => {
  it("throws when no header can be found", async () => {
    csv.decodeStatementText.mockReturnValue("a,b\n1,2");
    await expect(statementRows(new Uint8Array(), "x.csv")).rejects.toThrow("noHeader");
  });

  it("reads a card file with only positive charges and marks the assumed sign", async () => {
    csv.decodeStatementText.mockReturnValue(
      "Date,Description,Amount\n01/02/2024,Coffee,10\n02/02/2024,Tea,20\n",
    );
    await expect(statementRows(new Uint8Array(), "card.csv")).resolves.toEqual({
      rows: [
        { date: "2024-02-01", description: "Coffee", amount: -10 },
        { date: "2024-02-02", description: "Tea", amount: -20 },
      ],
      skipped: 0,
      source: "card",
      signAssumed: true,
    });
  });

  it("keeps a signed bank file and does not assume the sign", async () => {
    csv.decodeStatementText.mockReturnValue(
      "Date,Description,Amount\n01/02/2024,Rent,-1000\n02/02/2024,Refund,50\n",
    );
    await expect(statementRows(new Uint8Array(), "bank.csv")).resolves.toMatchObject({
      source: "bank",
      signAssumed: false,
    });
  });

  it("treats a short row as a blank date cell", async () => {
    csv.decodeStatementText.mockReturnValue("Description,Amount,Date\nCoffee,10\n");
    await expect(statementRows(new Uint8Array(), "card.csv")).resolves.toMatchObject({
      rows: [],
      skipped: 1,
    });
  });

  it("still reads a file whose header has no date column", async () => {
    csv.decodeStatementText.mockReturnValue("Description,Amount\nCoffee,10\n");
    await expect(statementRows(new Uint8Array(), "card.csv")).resolves.toMatchObject({
      rows: [],
      skipped: 1,
      source: "card",
      signAssumed: true,
    });
  });

  it("does not assume a sign when the export has a negative charge", async () => {
    csv.decodeStatementText.mockReturnValue(
      "Date,Description,Amount\n01/02/2024,Coffee,10\n02/02/2024,Refund,-5\n03/02/2024,Tea,20\n",
    );
    await expect(statementRows(new Uint8Array(), "mixed.csv")).resolves.toMatchObject({
      source: "card",
      signAssumed: false,
    });
  });

  it("reads month-first dates and debit/credit columns", async () => {
    csv.decodeStatementText.mockReturnValue(
      "Date,Description,Debit,Credit\n01/13/2024,Card,10,\n01/14/2024,Salary,,100\n",
    );
    await expect(statementRows(new Uint8Array(), "bank.csv")).resolves.toMatchObject({
      rows: [
        { date: "2024-01-13", description: "Card", amount: -10 },
        { date: "2024-01-14", description: "Salary", amount: 100 },
      ],
      signAssumed: false,
    });
  });
});
