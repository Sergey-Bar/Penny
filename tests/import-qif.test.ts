import { describe, expect, it } from "vitest";
import { parseQif } from "@/lib/import/qif";
import { readImportSource } from "@/lib/import/read";

describe("QIF import", () => {
  it("parses transactions terminated by ^", () => {
    const rows = parseQif(`!Type:Bank
D05/02/2026
T-120.50
PSupermarket
MGroceries
LFood:Groceries
C*
^
D05/03/2026
T50.00
PRefund
^`);
    expect(rows).toEqual([
      {
        date: "2026-02-05",
        amount: -120.5,
        payee: "Supermarket",
        memo: "Groceries",
        category: "Food:Groceries",
        cleared: "*",
      },
      {
        date: "2026-03-05",
        amount: 50,
        payee: "Refund",
        memo: null,
        category: null,
        cleared: null,
      },
    ]);
  });

  it("accepts a day-first date when the first part cannot be a month", () => {
    expect(parseQif("D25/05/2026\nT-1\nPShop\n^")[0].date).toBe("2026-05-25");
  });

  it("handles a single-digit day and pads zero-padded days", () => {
    expect(parseQif("D05/03/2024\nT-1\nPShop\n^")[0].date).toBe("2024-03-05");
    expect(parseQif("D1/2/2024\nT-1\nPShop\n^")[0].date).toBe("2024-02-01");
  });

  it("turns QIF into import rows", async () => {
    const result = await readImportSource({
      name: "money.qif",
      bytes: new TextEncoder().encode(`!Type:Bank
D05/02/2026
T-12
PShop
^`),
    });
    expect(result.format).toBe("csv");
    expect(result.sheets[0].rows).toEqual([
      ["Date", "Description", "Amount", "Memo", "Category"],
      ["2026-02-05", "Shop", "-12", "", ""],
    ]);
  });

  it("skips incomplete records", () => {
    expect(parseQif("D05/02/2026\nT-1\n^\nT5\nPNo date\n^")).toEqual([]);
  });
});
