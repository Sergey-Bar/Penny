import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";

const hiddenRows = vi.hoisted(() => ({ value: [] as string[] }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));
vi.mock("@/server/lib/account-privacy", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/account-privacy")>();
  return { ...actual, viewerHiddenRows: vi.fn(async () => hiddenRows.value) };
});

import { trackerSpend } from "@/server/db/queries/tracker-spend";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;

async function addExpense(
  description: string,
  amount: number,
  hash: string,
  account = "A1",
): Promise<number> {
  const row = await pg.owner.get<{ id: string }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind)
     VALUES (1, $1, '2026-05-10', '2026-05-10', $2, 'ILS', $2, 'ILS', $3, 'normal', 'completed',
             'manual', 1, $4, 'expense')
     RETURNING id::text AS id`,
    [account, -amount, description, hash],
  );
  return Number(row!.id);
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_tracker_spend");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Tracker spend', 'tracker-spend')",
  );
  await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', '2026-01-01', 'completed', '2026-01-01')`,
  );
  const a = await addExpense("Shop", 100, "tag-1", "A1");
  const b = await addExpense("Cafe", 25, "tag-2", "A2");
  await pg.owner.query(
    "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, $1, 'food')",
    [a],
  );
  await pg.owner.query(
    "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, $1, 'food')",
    [b],
  );
  const payee = await pg.owner.get<{ id: string }>(
    "INSERT INTO payees (workspace_id, name) VALUES (1, 'Cafe') RETURNING id::text AS id",
  );
  await pg.owner.query("UPDATE transactions SET payee_id = $1 WHERE id = $2", [
    Number(payee!.id),
    b,
  ]);
});

beforeEach(() => {
  hiddenRows.value = [];
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("tracker dimension spend", () => {
  it("sums by tag, account and payee", async () => {
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "tag", "food")).toBe(125);
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "account", "A2")).toBe(25);
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "payee", "cafe")).toBe(25);
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "category", "food")).toBe(0);
  });
});

it("excludes a viewer's hidden rows across all non-category dimensions", async () => {
  const id = await addExpense("Example", 100, "hidden");
  await pg.owner.query(
    "INSERT INTO transaction_tags(workspace_id, transaction_id, tag) VALUES (1, $1, 'trip')",
    [id],
  );
  const payee = await pg.owner.get<{ id: string }>(
    "INSERT INTO payees (workspace_id, name) VALUES (1, 'Example') RETURNING id::text AS id",
  );
  await pg.owner.query("UPDATE transactions SET payee_id = $1 WHERE id = $2", [
    Number(payee!.id),
    id,
  ]);
  for (const [dimension, target] of [
    ["tag", "trip"],
    ["account", "A1"],
    ["payee", "Example"],
  ] as const) {
    expect(await trackerSpend(1, "2026-05-10", "2026-05-10", dimension, target, ["A1"])).toBe(0);
    expect(await trackerSpend(2, "2026-05-10", "2026-05-10", dimension, target, [])).toBe(0);
  }
});

it("rechecks visibility on every tag request after access withdrawal", async () => {
  const { GET } = await import("@/app/api/trackers/spend/route");
  const id = await addExpense("Fixture", 100, "withdraw");
  await pg.owner.query(
    "INSERT INTO transaction_tags(workspace_id, transaction_id, tag) VALUES (1, $1, 'withdraw')",
    [id],
  );
  const request = new Request(
    "http://localhost/api/trackers/spend?from=2026-05-01&to=2026-05-31&dimension=tag&target=withdraw",
  );
  hiddenRows.value = [];
  expect(await (await GET(request)).json()).toEqual({ spent: 100 });
  hiddenRows.value = ["A1"];
  expect(await (await GET(request)).json()).toEqual({ spent: 0 });
});
