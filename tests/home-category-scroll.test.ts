import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
let home: typeof import("@/server/db/queries/home");
const workspaceId = 1;
const syncRunId = 1;
let foodId: number;
let groceriesId: number;
let restaurantsId: number;

async function addExpense(
  categoryId: number,
  description: string,
  amount: number,
  sequence: number,
) {
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, category_id, flow_type)
     VALUES ($1, 'A1', '2026-03-10', '2026-03-10', $2, 'ILS', $2, 'ILS', $3, 'normal',
       'completed', 'manual', $4, $5, 'expense', $6, 'expense')`,
    [workspaceId, -amount, description, syncRunId, `scroll-test-${sequence}`, categoryId],
  );
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_home_scroll");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  home = await import("@/server/db/queries/home");
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Scroll', 'scroll')", [
    workspaceId,
  ]);
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, status, scrape_from_date, started_at)
     VALUES ($1, $2, 'manual', 'completed', '2026-01-01', now())`,
    [syncRunId, workspaceId],
  );
  foodId = (await pg.owner.get<{ id: number }>(
    "INSERT INTO categories (workspace_id, name, color, icon, kind) VALUES ($1, 'Food', '#111111', 'utensils', 'expense') RETURNING id::int AS id",
    [workspaceId],
  ))!.id;
  groceriesId = (await pg.owner.get<{ id: number }>(
    "INSERT INTO categories (workspace_id, name, color, icon, kind, parent_id) VALUES ($1, 'Groceries', '#222222', 'cart', 'expense', $2) RETURNING id::int AS id",
    [workspaceId, foodId],
  ))!.id;
  restaurantsId = (await pg.owner.get<{ id: number }>(
    "INSERT INTO categories (workspace_id, name, color, icon, kind) VALUES ($1, 'Restaurants', '#333333', 'fork', 'expense') RETURNING id::int AS id",
    [workspaceId],
  ))!.id;

  await addExpense(groceriesId, "Groceries Store", 300, 1);
  await addExpense(foodId, "Food Store", 200, 2);
  await addExpense(restaurantsId, "Cafe", 120, 3);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("home category scroll", () => {
  it("reuses the snapshot the route already read instead of grouping spend twice", async () => {
    const snapshot = await home.getCategorySnapshot(workspaceId, "2026-03-01", "2026-03-31", 100);
    expect(snapshot.map((item) => item.name)).toEqual(["Food", "Restaurants"]);

    const scroll = await home.getCategoryScroll(
      workspaceId,
      "2026-03-01",
      "2026-03-31",
      6,
      snapshot,
    );
    expect(scroll.map((item) => item.name)).toEqual(["Food", "Restaurants"]);
    expect(scroll.find((item) => item.name === "Food")?.spent).toBe(500);
    expect(await home.getCategoryScroll(workspaceId, "2026-03-01", "2026-03-31", 6, [])).toEqual(
      [],
    );
  });

  it("keeps the icon, six-month trend and top merchants for each block", async () => {
    const snapshot = await home.getCategorySnapshot(workspaceId, "2026-03-01", "2026-03-31", 100);
    const scroll = await home.getCategoryScroll(
      workspaceId,
      "2026-03-01",
      "2026-03-31",
      6,
      snapshot,
    );
    const food = scroll.find((item) => item.name === "Food");
    expect(food?.icon).toBe("utensils");
    expect(food?.trend).toHaveLength(6);
    expect(food?.trend.at(-1)).toBe(500);
    expect(food?.trend[0]).toBe(0);
    expect(food?.topMerchants).toEqual([
      { merchant: "Groceries Store", amount: 300 },
      { merchant: "Food Store", amount: 200 },
    ]);
  });

  it("can still compute its own snapshot for callers that do not pass one", async () => {
    const scroll = await home.getCategoryScroll(workspaceId, "2026-03-01", "2026-03-31", 6);
    expect(scroll.find((item) => item.name === "Restaurants")?.spent).toBe(120);
  });
});
