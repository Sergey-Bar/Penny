import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

// L1: every Pip fact is a read-only projection of the household database. Each one is called on a
// sparse workspace with one transaction, so a missing table, a null aggregate or a broken filter
// fails here instead of in a chat answer.
let pg: TestDatabase;
let facts: typeof import("@/server/pip/facts");
let workspace = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_facts");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  facts = await import("@/server/pip/facts");
  const ws = await pg.owner.get<{ id: number }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Facts', 'facts') RETURNING id::int AS id",
  );
  workspace = ws!.id;
  const category = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, kind, color, icon)
     VALUES ($1, 'Groceries', 'expense', '#81B482', 'cart') RETURNING id::int AS id`,
    [workspace],
  );
  const run = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'leumi', '2026-01-10', 'completed', '2026-01-01') RETURNING id::int AS id`,
    [workspace],
  );
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, category_id, flow_type)
     VALUES ($1, '1', '2026-01-10', '2026-01-10', -120, 'ILS', -120, 'ILS',
             'Supermarket', 'normal', 'completed', 'leumi', $2, 'facts-1', 'expense', $3, 'expense')`,
    [workspace, run!.id, category!.id],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("Pip facts", () => {
  it("formats money and percentages", () => {
    expect(facts.money(10.5, "he")).toMatchObject({ amount: 10.5, minor: 1050, currency: "ILS" });
    expect(facts.money(10.5, "en").formatted).toContain("11");
    expect(facts.percent(12.345, 1)).toBe("12.3%");
  });

  it("computes the current and previous budget period", async () => {
    const current = await facts.currentBudgetPeriod(workspace, "2026-01-15");
    const previous = await facts.previousBudgetPeriod(workspace, "2026-01-15");
    expect(current.from <= current.to).toBe(true);
    expect(previous.label).not.toBe(current.label);
  });

  it("answers every household fact without throwing on a sparse workspace", async () => {
    const locale = "he" as const;
    const period = await facts.currentBudgetPeriod(workspace, "2026-01-15");
    const results = {
      accounts: await facts.accountsFact(workspace, locale),
      spending: await facts.spendingFact(workspace, locale, period.from, period.to, period.label),
      spendingFiltered: await facts.spendingFact(
        workspace,
        locale,
        period.from,
        period.to,
        period.label,
        "Groceries",
        "super",
      ),
      income: await facts.incomeFact(workspace, locale),
      budget: await facts.budgetFact(workspace, locale),
      cash: await facts.cashFact(workspace, locale),
      forecast: await facts.forecastFact(workspace, locale),
      goals: await facts.goalsFact(workspace, locale),
      recurring: await facts.recurringFact(workspace, locale),
      fees: await facts.feesFact(workspace, locale),
      netWorth: await facts.netWorthFact(workspace, locale),
      pension: await facts.pensionFact(workspace, locale),
      insurance: await facts.insuranceFact(workspace, locale),
      planned: await facts.plannedFact(workspace, locale),
      insights: await facts.insightsFact(workspace, locale),
      sync: await facts.syncFact(workspace),
      categories: await facts.categoriesFact(workspace),
      rules: await facts.rulesFact(workspace),
      search: await facts.transactionSearchFact(workspace, locale, {
        from: period.from,
        to: period.to,
        query: "super",
      }),
      searchByKind: await facts.transactionSearchFact(workspace, locale, {
        kind: "expense",
        limit: 5,
      }),
    };

    for (const [name, value] of Object.entries(results)) {
      expect(value, name).toBeTypeOf("object");
      expect(value, name).not.toBeNull();
    }
  });

  it("returns a stable shape for an unknown workspace", async () => {
    await expect(facts.accountsFact(999_999, "en")).resolves.toMatchObject({ banks: [] });
    await expect(facts.syncFact(999_999)).resolves.toMatchObject({ credentials: [] });
    await expect(facts.categoriesFact(999_999)).resolves.toMatchObject({ categories: [] });
  });
});
