import type Database from "better-sqlite3";
import { addDays, addMonths } from "@/server/lib/date-utils";
import { DANA, DANA_BANK, DANA_CARD, YOAV, YOAV_CARD } from "./accounts";

export function seedBudgets(
  db: Database.Database,
  ws: number,
  categoryId: (name: string) => number | null,
): void {
  const budget = db.prepare(
    `INSERT INTO budgets (workspace_id, category_id, monthly_amount, is_auto) VALUES (?, ?, ?, 0)
     ON CONFLICT(workspace_id, category_id) DO UPDATE SET monthly_amount = excluded.monthly_amount`,
  );
  const amounts: Record<string, number> = {
    Groceries: 2_800,
    Restaurants: 900,
    "Coffee & Cafes": 300,
    Fuel: 700,
    Transport: 300,
    Shopping: 800,
    Entertainment: 500,
    Health: 350,
    "Bills & Utilities": 600,
    Arnona: 700,
    Electricity: 550,
    Water: 220,
    Subscriptions: 250,
    "Clothing & Shoes": 600,
    Furniture: 400,
    "Kids & Childcare": 2_100,
    Insurance: 450,
    "Sports & Hobbies": 350,
  };
  for (const [name, amount] of Object.entries(amounts)) {
    const id = categoryId(name);
    if (id != null) budget.run(ws, id, amount);
  }
}

/** Trackers, so the Trackers page is not empty in the demo: one per profile, like the real app. */
export function seedTrackers(
  db: Database.Database,
  ws: number,
  today: string,
  categoryId: (name: string) => number | null,
): void {
  const ids = (names: string[]) => names.map(categoryId).filter((n): n is number => n != null);
  const trackers = [
    {
      id: "demo-eating-out",
      name: "אוכל בחוץ",
      categoryIds: ids(["Restaurants"]),
      from: addDays(today, -30),
      to: today,
      limit: 800,
    },
    {
      id: "demo-groceries",
      name: "סופר",
      categoryIds: ids(["Groceries"]),
      from: addDays(today, -30),
      to: today,
      limit: 3_000,
    },
    {
      id: "demo-shopping",
      name: "קניות וביגוד",
      categoryIds: ids(["Shopping", "Clothing & Shoes"]),
      from: addDays(today, -30),
      to: addDays(today, 10),
      limit: 1_500,
    },
  ].filter((t) => t.categoryIds.length > 0);
  const upsert = db.prepare(
    `INSERT INTO synced_preferences (workspace_id, profile, key, value, revision) VALUES (?, ?, 'trackers', ?, 1)
     ON CONFLICT(workspace_id, profile, key) DO NOTHING`,
  );
  for (const { id } of db.prepare("SELECT id FROM profiles WHERE workspace_id = ?").all(ws) as {
    id: number;
  }[]) {
    upsert.run(ws, `p${id}`, JSON.stringify(trackers));
  }
}

export function seedPlanned(
  db: Database.Database,
  ws: number,
  today: string,
  categoryId: (name: string) => number | null,
): void {
  const planned = db.prepare(
    `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments,
       match_pattern, category_id, owner, notes, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned')`,
  );
  planned.run(
    ws,
    "חופשה משפחתית ביפן",
    18_000,
    addDays(today, 75),
    DANA_CARD.account,
    "card",
    1,
    "יפן",
    categoryId("Travel"),
    DANA,
    "כולל טיסות ומלונות",
  );
  planned.run(
    ws,
    "מזגן לסלון",
    6_490,
    addDays(today, 24),
    DANA_BANK.account,
    "bank",
    1,
    "מזגן",
    categoryId("Home"),
    "shared",
    null,
  );
  planned.run(
    ws,
    "מחשב נייד",
    5_400,
    addDays(today, 40),
    YOAV_CARD.account,
    "card",
    3,
    "מחשב",
    null,
    YOAV,
    "שלושה תשלומים",
  );
}

export function seedGoals(db: Database.Database, ws: number, today: string): void {
  const goal = db.prepare(
    "INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount, kind, details) VALUES (?, ?, ?, ?, ?, 'general', ?)",
  );
  // A goal date is a month, not a day.
  goal.run(
    ws,
    "חופשה משפחתית ביפן",
    30_000,
    addMonths(today, 10).slice(0, 7),
    7_500,
    JSON.stringify({ icon: "✈️", color: "indigo", monthly: 1_500, dated: true }),
  );
  goal.run(
    ws,
    "קרן חירום",
    60_000,
    addMonths(today, 18).slice(0, 7),
    24_000,
    JSON.stringify({ icon: "🛟", color: "green", monthly: 1_000, dated: true }),
  );
}
