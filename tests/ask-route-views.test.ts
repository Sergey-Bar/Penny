import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => Object.assign((key: string) => key, { raw: () => [] as string[] }),
}));

const cash = {
  safeToSpend: -25_616,
  bank: 21_190,
  billsDue: 11_191,
  bankDebitsDue: 5_615,
  reservedCash: 30_000,
  salaryExpected: 0,
  until: "2027-01-10",
  daysLeft: 17,
};
vi.mock("@/app/api/cash-ahead/route", () => ({ GET: async () => Response.json(cash) }));

let POST: typeof import("@/app/api/ask/route").POST;
let ws: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-ask-views-"));
  const { getDb } = await import("@/server/db");
  const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
  const { israelToday } = await import("@/server/lib/date-utils");
  ws = getWorkspaceIdFromRequest(new Request("http://127.0.0.1/"));
  const db = getDb();
  const sync = Number(
    db
      .prepare(
        "INSERT INTO sync_runs (workspace_id,provider,status,scrape_from_date,started_at) VALUES (?,'manual','completed','2026-01-01','2026-11-01')",
      )
      .run(ws).lastInsertRowid,
  );
  const today = israelToday();
  const add = db.prepare(
    `INSERT INTO transactions (workspace_id,account_number,date,processed_date,original_amount,original_currency,
       charged_amount,charged_currency,description,type,status,provider,sync_run_id,dedup_hash,kind,flow_type,
       business_share_pct,deleted_at)
     VALUES (?,'1',?,?,?,?,?,?,?,'normal','completed','manual',?,?,?,?,?,?)`,
  );
  const row = (
    hash: string,
    description: string,
    amount: number,
    currency: string,
    kind: "expense" | "income",
    share = 0,
    deleted: string | null = null,
  ) =>
    add.run(
      ws,
      today,
      today,
      amount,
      currency,
      amount,
      currency,
      description,
      sync,
      hash,
      kind,
      kind,
      share,
      deleted,
    );
  row("grocer", "Grocer", -100, "ILS", "expense");
  row("dup", "Duplicate charge", -2000, "ILS", "expense", 0, "2026-11-01");
  row("usd", "Amazon US", -500, "USD", "expense");
  row("office", "Office chair", -1000, "ILS", "expense", 50);
  row("salary", "Salary", 8000, "ILS", "income");
  row("salary-dup", "Salary", 8000, "ILS", "income", 0, "2026-11-01");
  row("usd-income", "Freelance", 300, "USD", "income");
  ({ POST } = await import("@/app/api/ask/route"));
});

const ask = async (question: string) =>
  (await (
    await POST(
      new Request("http://127.0.0.1/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
      }),
    )
  ).json()) as {
    sentence: string;
    numbers: { label: string; value: string }[];
    rows: { label: string; amount: string }[];
  };

const num = (a: Awaited<ReturnType<typeof ask>>, label: string) =>
  a.numbers.find((n) => n.label === label)?.value;

describe("/api/ask totals", () => {
  it("leaves deleted and foreign-currency rows out and counts only the personal share", async () => {
    const a = await ask("how much did I spend today");
    expect(num(a, "nTotal")).toContain("₪600");
    expect(num(a, "nCount")).toBe("2");
    expect(a.rows.map((r) => r.label)).toEqual(["Office chair", "Grocer"]);
    expect(a.rows[0].amount).toContain("₪500");
  });

  it("does the same for income", async () => {
    const a = await ask("how much did I earn today");
    expect(num(a, "nTotal")).toContain("₪8,000");
    expect(num(a, "nCount")).toBe("1");
  });
});

describe("/api/ask until payday", () => {
  it("says the money is short and shows every part of the sum", async () => {
    const a = await ask("how much is left until payday");
    expect(a.sentence).toBe("paydayShort");
    expect(a.numbers.map((n) => n.label)).toEqual([
      "nBank",
      "nBills",
      "nDebits",
      "nReserved",
      "nSalary",
    ]);
    expect(num(a, "nReserved")).toContain("30,000");
  });

  it("keeps the plain answer when money is left", async () => {
    Object.assign(cash, { safeToSpend: 4_384, bankDebitsDue: 0, reservedCash: 0 });
    const a = await ask("how much is left until payday");
    expect(a.sentence).toBe("payday");
    expect(a.numbers.map((n) => n.label)).toEqual(["nBank", "nBills", "nSalary"]);
  });
});
