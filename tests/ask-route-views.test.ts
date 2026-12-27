import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => Object.assign((key: string) => key, { raw: () => [] as string[] }),
}));

vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: () => 1,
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
let pg: TestDatabase;

beforeAll(async () => {
  pg = await createTestDatabase("penny_ask_views");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Ask', 'ask') ON CONFLICT DO NOTHING",
  );
  const { israelToday } = await import("@/server/lib/date-utils");
  const sync = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 'manual', 'completed', '2026-01-01', '2026-11-01') RETURNING id::int AS id`,
  );
  const today = israelToday();
  const add = async (
    hash: string,
    description: string,
    amount: number,
    currency: string,
    kind: "expense" | "income",
    share = 0,
    deleted: string | null = null,
  ) => {
    await pg.owner.query(
      `INSERT INTO transactions (workspace_id, account_number, date, processed_date,
         original_amount, original_currency, charged_amount, charged_currency, description,
         type, status, provider, sync_run_id, dedup_hash, kind, flow_type,
         business_share_pct, deleted_at)
       VALUES (1, '1', $1, $1, $2, $3, $2, $3, $4, 'normal', 'completed', 'manual', $5,
               $6, $7, $7, $8, $9)`,
      [today, amount, currency, description, sync!.id, hash, kind, share, deleted],
    );
  };
  await add("grocer", "Grocer", -100, "ILS", "expense");
  await add("dup", "Duplicate charge", -2000, "ILS", "expense", 0, "2026-11-01");
  await add("usd", "Amazon US", -500, "USD", "expense");
  await add("office", "Office chair", -1000, "ILS", "expense", 50);
  await add("salary", "Salary", 8000, "ILS", "income");
  await add("salary-dup", "Salary", 8000, "ILS", "income", 0, "2026-11-01");
  await add("usd-income", "Freelance", 300, "USD", "income");
  ({ POST } = await import("@/app/api/ask/route"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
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
