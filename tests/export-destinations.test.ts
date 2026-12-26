import { describe, expect, it, vi } from "vitest";
import {
  appendGoogleSheetsRows,
  commitMoneyMatterExport,
  formatExport,
  moneyMatterExportPreview,
  sendYnabTransactions,
  toCsv,
  toGoogleSheetsRows,
  toJson,
  toYnabTsv,
  type ExportTransaction,
} from "@/server/export/destinations";

const rows: ExportTransaction[] = [
  {
    date: "2026-12-01",
    amount: -45.5,
    description: "Coffee, shop",
    memo: "morning",
    account: "Visa",
    currency: "ILS",
    source: "riseup",
    identifier: "tx-1",
  },
  {
    date: "2026-12-02",
    amount: 1200,
    description: "Salary",
    memo: null,
    account: "Bank",
    currency: "ILS",
    source: "riseup",
    identifier: "tx-2",
  },
];

describe("export destinations", () => {
  it("writes CSV with escaped cells and a JSON envelope", () => {
    const csv = toCsv(rows);
    expect(csv).toContain('"Coffee, shop"');
    expect(csv).toContain("2026-12-02,1200,Salary");
    const json = JSON.parse(formatExport("json", rows));
    expect(json).toEqual(JSON.parse(toJson(rows)));
    expect(json.format).toBe("penny-transactions-export");
    expect(json.transactions).toHaveLength(2);
  });

  it("writes YNAB tab-separated outflow and inflow columns", () => {
    const tsv = toYnabTsv(rows);
    const lines = tsv.trim().split("\n");
    expect(lines[0]).toBe("Date\tPayee\tMemo\tOutflow\tInflow");
    expect(lines[1]).toBe("2026-12-01\tCoffee, shop\tmorning\t45.50\t0.00");
    expect(lines[2]).toBe("2026-12-02\tSalary\t\t0.00\t1200.00");
  });

  it("builds Google Sheets rows with a header", () => {
    const sheet = toGoogleSheetsRows(rows);
    expect(sheet[0]).toEqual([
      "Date",
      "Description",
      "Amount",
      "Currency",
      "Account",
      "Source",
      "Identifier",
    ]);
    expect(sheet[2][0]).toBe("2026-12-02");
  });

  it("requires explicit approval bound to the MoneyMatter preview hash before writing", async () => {
    const preview = moneyMatterExportPreview(rows);
    expect(preview.requiresApproval).toBe(true);
    expect(preview.rows).toBe(2);
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 201 }));
    await expect(
      commitMoneyMatterExport(
        {
          accessToken: "token",
          transactions: rows,
          approval: { approved: false, previewHash: preview.previewHash, approvals: 0 },
        },
        fetchImpl as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/explicit approval/);
    await expect(
      commitMoneyMatterExport(
        {
          accessToken: "token",
          transactions: rows,
          approval: { approved: true, previewHash: "wrong", approvals: 1 },
        },
        fetchImpl as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/does not match/);
    expect(fetchImpl).not.toHaveBeenCalled();
    const result = await commitMoneyMatterExport(
      {
        accessToken: "token",
        transactions: rows,
        approval: { approved: true, previewHash: preview.previewHash, approvals: 1 },
      },
      fetchImpl as unknown as typeof fetch,
    );
    expect(result).toEqual({ sent: 2, skipped: 0 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.moneymatter.app/api/v1/transactions");
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({
      external_id: "tx-1",
      amount: -45.5,
    });
  });

  it("appends Google Sheets rows and sends YNAB transactions with the user's token", async () => {
    const seen: { url: string; method: string; body: unknown }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      seen.push({
        url,
        method: init?.method ?? "GET",
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(JSON.stringify({ data: { transaction_ids: ["a", "b"] } }), {
        status: 200,
      });
    }) as unknown as typeof fetch;
    await expect(
      appendGoogleSheetsRows(
        {
          spreadsheetId: "sheet-1",
          range: "Transactions!A1",
          accessToken: "tok",
          transactions: rows,
        },
        fetchImpl,
      ),
    ).resolves.toEqual({ rows: 2 });
    expect(seen[0].url).toContain(
      "sheets.googleapis.com/v4/spreadsheets/sheet-1/values/Transactions!A1:append",
    );
    await expect(
      sendYnabTransactions(
        { accessToken: "tok", budgetId: "b-1", accountId: "acc-1", transactions: rows },
        fetchImpl,
      ),
    ).resolves.toEqual({ created: 2 });
    expect(seen[1].url).toBe("https://api.ynab.com/v1/budgets/b-1/transactions");
    expect((seen[1].body as { transactions: { amount: number }[] }).transactions[0].amount).toBe(
      -45500,
    );
  });
});
