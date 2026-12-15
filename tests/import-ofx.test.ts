import { describe, expect, it } from "vitest";
import { ofxDate, parseOfx } from "@/lib/import/ofx";
import { readImportSource } from "@/lib/import/read";
import { toOfx } from "@/lib/ofx";

describe("OFX/QFX import", () => {
  it("reads a SGML 1.x statement with signed amounts and fit ids", () => {
    const statement = parseOfx(`OFXHEADER:100
DATA:OFXSGML
<OFX>
<BANKMSGSRSV1><STMTTRNRS><STMTRS>
<CURDEF>ILS
<BANKACCTFROM><ACCTID>1234</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260502120000.000[-5:EST]
<TRNAMT>-120.50
<FITID>fit-1
<NAME>Supermarket
<MEMO>Groceries
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260503
<TRNAMT>50.00
<FITID>fit-2
<NAME>Refund
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`);

    expect(statement.accountNumber).toBe("1234");
    expect(statement.currency).toBe("ILS");
    expect(statement.transactions).toHaveLength(2);
    expect(statement.transactions[0]).toMatchObject({
      fitId: "fit-1",
      date: "2026-05-02",
      amount: -120.5,
      currency: "ILS",
      description: "Supermarket · Groceries",
      type: "DEBIT",
    });
    expect(statement.transactions[1]).toMatchObject({ fitId: "fit-2", amount: 50 });
  });

  it("reads the XML 2.x dialect with closing tags", () => {
    const statement = parseOfx(`<?xml version="1.0" encoding="UTF-8"?>
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS>
<CURDEF>USD</CURDEF>
<BANKACCTFROM><ACCTID>9876</ACCTID></BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT</TRNTYPE>
<DTPOSTED>20260101120000</DTPOSTED>
<TRNAMT>-10.00</TRNAMT>
<FITID>x-1</FITID>
<NAME>Shop</NAME>
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`);
    expect(statement.accountNumber).toBe("9876");
    expect(statement.currency).toBe("USD");
    expect(statement.transactions).toEqual([
      {
        fitId: "x-1",
        date: "2026-01-01",
        amount: -10,
        currency: "USD",
        description: "Shop",
        memo: null,
        type: "DEBIT",
      },
    ]);
  });

  it("skips a movement without a usable date or amount", () => {
    const statement = parseOfx(`<OFX><STMTTRN>
<DTPOSTED>not-a-date
<TRNAMT>-1
<FITID>a
</STMTTRN><STMTTRN>
<DTPOSTED>20260101
<TRNAMT>not-a-number
<FITID>b
</STMTTRN><STMTTRN>
<DTPOSTED>20260102
<TRNAMT>-5
<FITID>c
</STMTTRN></OFX>`);
    expect(statement.transactions.map((txn) => txn.fitId)).toEqual(["c"]);
  });

  it("turns an OFX file into import rows with a stable identifier column", async () => {
    const result = await readImportSource({
      name: "bank.ofx",
      bytes: new TextEncoder().encode(
        `<OFX><CURDEF>ILS<STMTTRN><DTPOSTED>20260502<TRNAMT>-12.5<FITID>f1<NAME>Shop</STMTTRN></OFX>`,
      ),
    });
    expect(result.format).toBe("csv");
    expect(result.sheets[0].rows).toEqual([
      ["Date", "Description", "Amount", "Currency", "Identifier"],
      ["2026-05-02", "Shop", "-12.5", "ILS", "f1"],
    ]);
  });

  it("parses the common OFX date shapes", () => {
    expect(ofxDate("20261231")).toBe("2026-12-31");
    expect(ofxDate("20261231235959.000[-2:IST]")).toBe("2026-12-31");
    expect(ofxDate("nope")).toBeNull();
  });

  it("rejects an impossible calendar date instead of rolling it over", () => {
    expect(ofxDate("20260231")).toBeNull();
    expect(ofxDate("20260229")).toBeNull();
    expect(ofxDate("20240229")).toBe("2024-02-29");
  });

  it("decodes escaped text, so a name with & or < reads back as written", () => {
    const statement = parseOfx(`<OFX><CURDEF>USD</CURDEF><STMTTRN>
<DTPOSTED>20260502</DTPOSTED>
<TRNAMT>-30.00</TRNAMT>
<FITID>f1</FITID>
<NAME>AT&amp;T</NAME>
<MEMO>Plan &lt;family&gt; &#8211; &#x5D0;</MEMO>
</STMTTRN></OFX>`);
    expect(statement.transactions[0]).toMatchObject({
      description: "AT&T · Plan <family> \u2013 \u05D0",
      memo: "Plan <family> \u2013 \u05D0",
    });
  });

  it("leaves invalid character refs as written, blanks encoded whitespace, keeps FITID raw", () => {
    const statement = parseOfx(`<OFX><CURDEF>USD</CURDEF><STMTTRN>
<DTPOSTED>20260502</DTPOSTED>
<TRNAMT>-30.00</TRNAMT>
<FITID>f&amp;1</FITID>
<NAME>A &#xD800; B &#1; C &#xFFFF; D &#x110000; E &#x1F600;</NAME>
<MEMO>&#32;&#x20;</MEMO>
</STMTTRN></OFX>`);
    expect(statement.transactions[0]).toMatchObject({
      fitId: "f&amp;1",
      description: "A &#xD800; B &#1; C &#xFFFF; D &#x110000; E \u{1F600}",
      memo: null,
    });
  });

  it("reads back Penny's own OFX export without leftover entities", () => {
    const exported = toOfx(
      [
        {
          number: "12-345",
          kind: "bank",
          currency: "ILS",
          txns: [{ id: 7, date: "2026-05-02", amount: -42.5, name: "Marks & Spencer" }],
        },
      ],
      "2026-05-03",
    );
    expect(exported).toContain("Marks &amp; Spencer");
    const statement = parseOfx(exported);
    expect(statement.transactions).toEqual([
      expect.objectContaining({ fitId: "penny-7", amount: -42.5, description: "Marks & Spencer" }),
    ]);
  });

  it("reads a comma decimal separator", () => {
    const statement = parseOfx(`<OFX><STMTTRN>
      <DTPOSTED>20260502
      <TRNAMT>-12,50
      <FITID>f1
      <NAME>Shop
    </STMTTRN></OFX>`);
    expect(statement.transactions[0].amount).toBe(-12.5);
  });
});
