import { describe, expect, it } from "vitest";
import { statementRows } from "@/lib/file-import";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("statement source inference", () => {
  it("does not call a positive-majority bank export a card", async () => {
    const file = await statementRows(
      bytes(
        "Date,Description,Amount,Balance\n01/02/2024,Deposit,100,1000\n02/02/2024,Deposit,50,1050",
      ),
      "bank.csv",
    );
    expect(file.source).toBe("bank");
    expect(file.rows.map((row) => row.amount)).toEqual([100, 50]);
    expect(file.signAssumed).toBe(false);
  });

  it("keeps a card statement a card even when its header is sparse", async () => {
    const file = await statementRows(
      bytes("Date,Description,Amount,Card\n01/02/2024,Shop,100,1234\n02/02/2024,Cafe,50,1234"),
      "card.csv",
    );
    expect(file.source).toBe("card");
    expect(file.signAssumed).toBe(true);
    expect(file.rows.map((row) => row.amount)).toEqual([-100, -50]);
  });

  it("treats debit/credit columns as a bank layout regardless of sign", async () => {
    const file = await statementRows(
      bytes("Date,Description,Debit,Credit\n01/02/2024,Deposit,,100\n02/02/2024,Shop,50,"),
      "bank.csv",
    );
    expect(file.source).toBe("bank");
  });

  it("keeps a card export with debit/credit columns a card", async () => {
    const file = await statementRows(
      bytes("Date,Description,Debit,Credit,Card number\n01/02/2024,Shop,50,,1234"),
      "card.csv",
    );
    expect(file.source).toBe("card");
  });
});
