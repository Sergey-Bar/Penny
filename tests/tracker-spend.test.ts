import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));
vi.mock("@/server/lib/account-privacy", () => ({ viewerHiddenRows: vi.fn() }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { trackerSpend } from "@/server/db/queries/tracker-spend";

function addExpense(description: string, amount: number, hash: string, account = "A1"): number {
  return Number(
    holder.db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind)
         VALUES (1, ?, '2026-05-10', '2026-05-10', ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed',
           'manual', 1, ?, 'expense')`,
      )
      .run(account, -amount, -amount, description, hash).lastInsertRowid,
  );
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  holder.db
    .prepare(
      "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (1, 'manual', datetime('now'), 'completed', '2026-01-01')",
    )
    .run();
});
afterEach(() => holder.db.close());

describe("tracker dimension spend", () => {
  it("sums by tag, account and payee", () => {
    const a = addExpense("Shop", 100, "tag-1", "A1");
    const b = addExpense("Cafe", 25, "tag-2", "A2");
    holder.db
      .prepare(
        "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, ?, 'food')",
      )
      .run(a);
    holder.db
      .prepare(
        "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, ?, 'food')",
      )
      .run(b);
    const payee = Number(
      holder.db.prepare("INSERT INTO payees (workspace_id, name) VALUES (1, 'Cafe')").run()
        .lastInsertRowid,
    );
    holder.db.prepare("UPDATE transactions SET payee_id = ? WHERE id = ?").run(payee, b);

    expect(trackerSpend(1, "2026-05-01", "2026-05-31", "tag", "food")).toBe(125);
    expect(trackerSpend(1, "2026-05-01", "2026-05-31", "account", "A2")).toBe(25);
    expect(trackerSpend(1, "2026-05-01", "2026-05-31", "payee", "cafe")).toBe(25);
    expect(trackerSpend(1, "2026-05-01", "2026-05-31", "category", "food")).toBe(0);
  });
});

it("excludes a viewer's hidden rows across all non-category dimensions", () => {
  const id = addExpense("Example", 100, "hidden");
  holder.db
    .prepare("INSERT INTO transaction_tags(workspace_id,transaction_id,tag) VALUES (1,?,'trip')")
    .run(id);
  const payee = holder.db
    .prepare("INSERT INTO payees(workspace_id,name) VALUES (1,'Example')")
    .run().lastInsertRowid;
  holder.db.prepare("UPDATE transactions SET payee_id=? WHERE id=?").run(payee, id);
  for (const [dimension, target] of [
    ["tag", "trip"],
    ["account", "A1"],
    ["payee", "Example"],
  ] as const) {
    expect(trackerSpend(1, "2026-05-10", "2026-05-10", dimension, target, ["A1"])).toBe(0);
    expect(trackerSpend(2, "2026-05-10", "2026-05-10", dimension, target, [])).toBe(0);
  }
});

it("rechecks visibility on every tag request after access withdrawal", async () => {
  const { viewerHiddenRows } = await import("@/server/lib/account-privacy");
  const { GET } = await import("@/app/api/trackers/spend/route");
  const id = addExpense("Fixture", 100, "withdraw");
  holder.db
    .prepare("INSERT INTO transaction_tags(workspace_id,transaction_id,tag) VALUES (1,?,'trip')")
    .run(id);
  const request = new Request(
    "http://localhost/api/trackers/spend?from=2026-05-01&to=2026-05-31&dimension=tag&target=trip",
  );
  vi.mocked(viewerHiddenRows).mockReturnValueOnce([]).mockReturnValueOnce(["A1"]);
  expect(await (await GET(request)).json()).toEqual({ spent: 100 });
  expect(await (await GET(request)).json()).toEqual({ spent: 0 });
});
