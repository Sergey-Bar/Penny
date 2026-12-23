import { describe, expect, it } from "vitest";
import {
  ImportReadError,
  parseHtmlTableAdvanced,
  readImportSource,
  selectSheets,
} from "@/lib/import/read";

const utf16be = (text: string) => {
  const le = Buffer.from(text, "utf16le");
  const be = Buffer.from(le);
  for (let i = 0; i < be.length; i += 2) {
    const first = be[i];
    be[i] = be[i + 1];
    be[i + 1] = first;
  }
  return be;
};

describe("HTML table expansion branches", () => {
  it("returns no rows when there is no table", () => {
    expect(parseHtmlTableAdvanced("plain text")).toEqual([]);
  });

  it("decodes named, decimal and hex entities", () => {
    const rows = parseHtmlTableAdvanced(
      "<table><tr><td>A &amp; B &lt; C &gt; D &quot;E&quot; F&nbsp;G &#65; &#x42;</td></tr></table>",
    );
    expect(rows).toEqual([['A & B < C > D "E" F G A B']]);
  });

  it("keeps out-of-range numeric entities instead of throwing", () => {
    const rows = parseHtmlTableAdvanced(
      "<table><tr><td>&#99999999; &#x110000; &#xD800; &#65;</td></tr></table>",
    );
    expect(rows).toEqual([["&#99999999; &#x110000; &#xD800; A"]]);
  });

  it("handles self-closing table and row elements", () => {
    const rows = parseHtmlTableAdvanced(
      "<table><tr><td>A</td></tr><tr/><tr><td>B</td></tr></table><table/>",
    );
    expect(rows).toEqual([["A"], ["B"]]);
  });

  it("carries rowspan cells through following rows, including trailing carry", () => {
    const html = `<table>
      <tr><td rowspan="3">A</td><td rowspan="2" colspan="2">B</td></tr>
      <tr><td>C</td></tr>
      <tr></tr>
    </table>`;
    expect(parseHtmlTableAdvanced(html)).toEqual([["A", "B", ""], ["A", "B", "", "C"], ["A"]]);
  });

  it("keeps a trailing rowspan carry alive for a later row", () => {
    const html = `<table>
      <tr><td rowspan="4">A</td></tr>
      <tr><td>B</td></tr>
      <tr></tr>
    </table>`;
    expect(parseHtmlTableAdvanced(html)).toEqual([["A"], ["A", "B"], ["A"]]);
  });
});

describe("readImportSource encoding and format branches", () => {
  it("decodes a UTF-16 little-endian BOM", async () => {
    const text = "Date,Description,Amount\n2024-01-01,Shop,10\n";
    const bytes = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
    const result = await readImportSource({ bytes, name: "le.csv" });
    expect(result.warnings.map((w) => w.code)).toContain("encodingFallback");
  });

  it("falls back to Windows-1255 when the bytes are not UTF-8", async () => {
    const bytes = Buffer.concat([Buffer.from([0xe9, 0xec, 0x2c, 0x41, 0x2c, 0x31, 0x0a])]);
    const result = await readImportSource({ bytes, name: "hebrew.csv" });
    expect(result.warnings.map((w) => w.code)).toContain("encodingFallback");
  });

  it("decodes a UTF-16 big-endian BOM", async () => {
    const text = "Date,Description,Amount\n2024-01-01,Shop,10\n";
    const bytes = Buffer.concat([Buffer.from([0xfe, 0xff]), utf16be(text)]);
    const result = await readImportSource({ bytes, name: "be.csv" });
    expect(result.sheets[0].rows[1]).toEqual(["2024-01-01", "Shop", "10"]);
    expect(result.warnings.map((w) => w.code)).toContain("encodingFallback");
  });

  it("detects UTF-16 without a BOM from the high-byte ratio", async () => {
    const text = "Date,Description,Amount\n2024-01-01,Shop,10\n";
    const bytes = Buffer.from(text, "utf16le");
    const result = await readImportSource({ bytes, name: "nobom.csv" });
    expect(result.sheets[0].rows[0]).toEqual(["Date", "Description", "Amount"]);
  });

  it("strips an Excel sep hint and rejects a blank-only file", async () => {
    const hinted = await readImportSource({
      bytes: Buffer.from("sep=;\nDate;Description;Amount\n2024-01-01;Shop;10\n"),
      name: "hint.csv",
    });
    expect(hinted.sheets[0].rows[0]).toEqual(["Date", "Description", "Amount"]);

    await expect(
      readImportSource({ bytes: Buffer.from("   "), name: "blank.csv" }),
    ).rejects.toMatchObject({ code: "noRows" });
  });

  it("rejects an oversized file and a PDF in the reader itself", async () => {
    await expect(
      readImportSource({
        bytes: new Uint8Array(25 * 1024 * 1024 + 1),
        name: "huge.csv",
      }),
    ).rejects.toMatchObject({ code: "tooLarge" });
    await expect(
      readImportSource({ bytes: Buffer.from("%PDF-1.4"), name: "statement.pdf" }),
    ).rejects.toMatchObject({ code: "pdfNeedsAI" });
  });

  it("rejects BIFF .xls bytes and accepts an HTML table with rows", async () => {
    await expect(
      readImportSource({
        bytes: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]),
        name: "old.xls",
      }),
    ).rejects.toMatchObject({ code: "xlsBinary" });

    const html = await readImportSource({
      bytes: Buffer.from("<table><tr><td>Date</td><td>Amount</td></tr></table>"),
      name: "table.html",
    });
    expect(html.format).toBe("html");
    expect(html.sheets[0].rows).toEqual([["Date", "Amount"]]);
  });

  it("reads QIF records with and without memo/category", async () => {
    const result = await readImportSource({
      bytes: Buffer.from(
        "!Type:Bank\nD05/02/2026\nT-12\nPShop\nMMemo\nLFood\n^\nD06/02/2026\nT-7\nPOther\n^\n",
      ),
      name: "records.qif",
    });
    expect(result.sheets[0].rows.slice(1)).toEqual([
      ["2026-02-05", "Shop", "-12", "Memo", "Food"],
      ["2026-02-06", "Other", "-7", "", ""],
    ]);
  });

  it("falls through an OFX wrapper with no transactions", async () => {
    const result = await readImportSource({
      bytes: Buffer.from("<OFX></OFX>"),
      name: "empty.ofx",
    });
    expect(result.format).toBe("csv");
  });

  it("reads an OFX transaction with no FITID as an empty identifier", async () => {
    const result = await readImportSource({
      bytes: Buffer.from(
        "<OFX><CURDEF>ILS<STMTTRN><DTPOSTED>20260502<TRNAMT>-12.5<NAME>Shop</STMTTRN></OFX>",
      ),
      name: "no-id.ofx",
    });
    expect(result.sheets[0].rows[1]).toEqual(["2026-05-02", "Shop", "-12.5", "ILS", ""]);
  });

  it("falls through a QIF header with no records", async () => {
    const result = await readImportSource({
      bytes: Buffer.from("!Type:Bank\n"),
      name: "empty.qif",
    });
    expect(result.format).toBe("csv");
  });

  it("rejects an HTML table with no rows", async () => {
    await expect(
      readImportSource({ bytes: Buffer.from("<table></table>"), name: "empty.html" }),
    ).rejects.toBeInstanceOf(ImportReadError);
  });

  it("rejects text that parses to no CSV rows", async () => {
    await expect(
      readImportSource({ bytes: Buffer.from(" \n \n"), name: "empty.csv" }),
    ).rejects.toMatchObject({ code: "noRows" });
  });
});

describe("selectSheets branches", () => {
  const result = {
    format: "csv" as const,
    date1904: false,
    encoding: "utf8" as const,
    warnings: [],
    sheets: [
      { name: "Visible", hidden: false, rows: [["a"]] },
      { name: "Hidden", hidden: true, rows: [["b"]] },
    ],
  };

  it("finds a named sheet and reports a missing name", () => {
    expect(selectSheets(result, "Visible")).toEqual([{ name: "Visible", rows: [["a"]] }]);
    expect(selectSheets(result, "Nope")).toEqual([]);
  });

  it("prefers visible sheets and falls back to hidden ones", () => {
    expect(selectSheets(result)).toEqual([{ name: "Visible", rows: [["a"]] }]);
    expect(
      selectSheets({
        ...result,
        sheets: [{ name: "Hidden", hidden: true, rows: [["b"]] }],
      }),
    ).toEqual([{ name: "Hidden", rows: [["b"]] }]);
  });
});
