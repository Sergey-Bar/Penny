import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: goals are stored in plan.ts (the task's goals query surface) with their trip plan and
// contribution links. These cases cover the empty list, custom extras, vacation actuals, the
// opening-balance + link sum, defensive JSON parsing and the workspace-scoped upsert/delete.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-goals-queries-"));

let db: Database.Database;
let plan: typeof import("@/server/db/queries/plan");
let ws = 0;
let other = 0;
let quiet = 0;
let travelId = 0;
let travelChildId = 0;
let seq = 0;
const goalIds: Record<string, number> = {};

function insertTxn(input: {
  workspace?: number;
  date: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  categoryId?: number | null;
  status?: "completed" | "pending";
  excluded?: boolean;
}): number {
  const workspace = input.workspace ?? ws;
  const run = db
    .prepare(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (?, 'manual', '2026-07-01', 'completed', '2026-07-01')`,
    )
    .run(workspace).lastInsertRowid;
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, is_excluded)
         VALUES (?, '1000', ?, ?, ?, 'ILS', ?, 'ILS', 'Goal row', 'normal', ?, 'manual', ?,
                 ?, ?, ?, ?)`,
      )
      .run(
        workspace,
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.status ?? "completed",
        run,
        `goal-${seq++}`,
        input.kind,
        input.categoryId ?? null,
        input.excluded ? 1 : 0,
      ).lastInsertRowid,
  );
}

function insertGoal(input: {
  name: string;
  targetAmount?: number;
  targetDate?: string;
  savedAmount?: number;
  kind?: "general" | "vacation";
  details?: string | null;
}): number {
  return Number(
    db
      .prepare(
        `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount, kind, details)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        ws,
        input.name,
        input.targetAmount ?? 1_000,
        input.targetDate ?? "2027-01",
        input.savedAmount ?? 0,
        input.kind ?? "general",
        input.details ?? null,
      ).lastInsertRowid,
  );
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  plan = await import("@/server/db/queries/plan");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const categories = await import("@/server/db/queries/categories");
  ws = createWorkspace("Goals").id;
  other = createWorkspace("Other goals").id;
  quiet = createWorkspace("Quiet goals").id;

  travelId = categories.getCategoryByName(ws, "Travel")!.id;
  travelChildId = categories.createParentCategory(ws, {
    name: "Trip Flights",
    kind: "expense",
    parentId: travelId,
  }).id;

  insertTxn({ date: "2026-07-10", amount: -300, kind: "expense", categoryId: travelId });
  insertTxn({ date: "2026-07-11", amount: -100, kind: "expense", categoryId: travelChildId });
  insertTxn({ date: "2026-07-12", amount: 50, kind: "expense", categoryId: travelId });
  insertTxn({
    date: "2026-07-13",
    amount: -999,
    kind: "expense",
    categoryId: travelId,
    excluded: true,
  });
  insertTxn({ date: "2026-08-01", amount: -500, kind: "expense", categoryId: travelId });
  insertTxn({ date: "2026-07-14", amount: -700, kind: "expense", categoryId: null });

  expect(
    plan.upsertGoal(ws, {
      name: "General goal",
      targetAmount: 10_000,
      targetDate: "2027-01",
      savedAmount: 1_000,
      extra: { icon: "star", color: "indigo", monthly: 250, dated: true },
    }),
  ).toBe(true);
  expect(
    plan.upsertGoal(ws, {
      name: "Plain goal",
      targetAmount: 2_000,
      targetDate: "2026-12",
      savedAmount: 0,
    }),
  ).toBe(true);
  expect(
    plan.upsertGoal(ws, {
      name: "Trip goal",
      targetAmount: 1_500,
      targetDate: "2026-07",
      savedAmount: 200,
      trip: {
        start: "2026-07-01",
        end: "2026-07-31",
        travelers: 2,
        lines: { flights: 1_000, lodging: 500 },
      },
    }),
  ).toBe(true);

  goalIds.general = (
    plan.listGoals(ws).find((g) => g.name === "General goal") as { id: number }
  ).id;
  goalIds.plain = (plan.listGoals(ws).find((g) => g.name === "Plain goal") as { id: number }).id;
  goalIds.badGeneral = insertGoal({ name: "Bad extras", details: "{not json" });
  goalIds.badVacation = insertGoal({
    name: "Bad trip",
    kind: "vacation",
    details: "{not json",
  });
  goalIds.nullTrip = insertGoal({ name: "Null trip", kind: "vacation", details: "null" });
  goalIds.linked = insertGoal({ name: "Linked goal", savedAmount: 100 });

  const keep = insertTxn({ date: "2026-07-02", amount: 200, kind: "transfer" });
  const excludedLink = insertTxn({
    date: "2026-07-03",
    amount: 500,
    kind: "transfer",
    excluded: true,
  });
  const wrongKind = insertTxn({ date: "2026-07-04", amount: 300, kind: "expense" });
  const pendingLink = insertTxn({
    date: "2026-07-05",
    amount: 400,
    kind: "transfer",
    status: "pending",
  });
  for (const transactionId of [keep, excludedLink, wrongKind, pendingLink]) {
    db.prepare(
      "INSERT INTO goal_links (transaction_id, goal_id, contribution) VALUES (?, ?, ?)",
    ).run(transactionId, goalIds.linked, transactionId === keep ? 200 : 999);
  }
});

describe("goal reads", () => {
  it("returns no goals for a workspace without any", () => {
    expect(plan.listGoals(quiet)).toEqual([]);
    expect(plan.listGoals(other)).toEqual([]);
  });

  it("orders by target date and keeps general extras and opening balances", () => {
    const goals = plan.listGoals(ws);
    const dates = goals.map((goal) => goal.targetDate);
    expect([...dates].sort()).toEqual(dates);

    const general = goals.find((goal) => goal.name === "General goal")!;
    expect(general).toMatchObject({
      kind: "general",
      icon: "star",
      color: "indigo",
      monthly: 250,
      dated: true,
      openingSavedAmount: 1_000,
      savedAmount: 1_000,
    });

    const plain = goals.find((goal) => goal.name === "Plain goal")!;
    expect(plain).toMatchObject({ openingSavedAmount: 0, savedAmount: 0 });
    expect(plain.icon).toBeUndefined();
  });

  it("parses a vacation plan and subtracts Travel spending between its dates", () => {
    const trip = plan.listGoals(ws).find((goal) => goal.name === "Trip goal")!;
    expect(trip).toMatchObject({
      kind: "vacation",
      actual: 350,
      trip: {
        start: "2026-07-01",
        end: "2026-07-31",
        travelers: 2,
        lines: { flights: 1_000, lodging: 500 },
      },
    });
  });

  it("survives corrupt or null goal details without throwing", () => {
    const goals = plan.listGoals(ws);
    expect(goals.find((goal) => goal.name === "Bad extras")).toMatchObject({
      openingSavedAmount: 0,
    });
    expect(goals.find((goal) => goal.name === "Bad trip")).toMatchObject({
      kind: "vacation",
      trip: null,
      actual: 0,
    });
    expect(goals.find((goal) => goal.name === "Null trip")).toMatchObject({
      trip: null,
      actual: 0,
    });
  });

  it("adds only completed, non-excluded transfer contributions to the opening balance", () => {
    const linked = plan.listGoals(ws).find((goal) => goal.name === "Linked goal")!;
    expect(linked).toMatchObject({ openingSavedAmount: 100, savedAmount: 300 });
  });

  it("drops a soft-deleted transfer from the goal's saved amount", () => {
    const goalId = insertGoal({ name: "Soft-deleted link", savedAmount: 10 });
    const txn = insertTxn({ date: "2026-07-10", amount: 150, kind: "transfer" });
    db.prepare(
      "INSERT INTO goal_links (transaction_id, goal_id, contribution) VALUES (?, ?, ?)",
    ).run(txn, goalId, 150);

    expect(plan.listGoals(ws).find((goal) => goal.id === goalId)?.savedAmount).toBe(160);

    db.prepare("UPDATE transactions SET deleted_at = '2026-07-11' WHERE id = ?").run(txn);
    expect(plan.listGoals(ws).find((goal) => goal.id === goalId)?.savedAmount).toBe(10);
  });
});

describe("goal writes", () => {
  it("updates an existing goal with new amounts and a trip", () => {
    expect(
      plan.upsertGoal(ws, {
        id: goalIds.plain,
        name: "Plain goal renamed",
        targetAmount: 3_000,
        targetDate: "2027-03",
        savedAmount: 25,
        extra: { icon: "home" },
      }),
    ).toBe(true);
    expect(plan.listGoals(ws).find((goal) => goal.id === goalIds.plain)).toMatchObject({
      name: "Plain goal renamed",
      targetAmount: 3_000,
      savedAmount: 25,
      icon: "home",
    });

    expect(
      plan.upsertGoal(ws, {
        id: goalIds.plain,
        name: "Plain goal renamed",
        targetAmount: 3_000,
        targetDate: "2026-07",
        savedAmount: 25,
        trip: {
          start: "2026-07-01",
          end: "2026-07-31",
          travelers: 1,
          lines: { food: 100 },
        },
      }),
    ).toBe(true);
    expect(plan.listGoals(ws).find((goal) => goal.id === goalIds.plain)).toMatchObject({
      kind: "vacation",
      trip: { start: "2026-07-01", end: "2026-07-31" },
    });
  });

  it("reports a missing or foreign goal instead of writing it", () => {
    expect(
      plan.upsertGoal(ws, {
        id: 999_999,
        name: "Missing",
        targetAmount: 100,
        targetDate: "2027-01",
        savedAmount: 0,
      }),
    ).toBe(false);
    expect(
      plan.upsertGoal(other, {
        id: goalIds.general,
        name: "Foreign",
        targetAmount: 100,
        targetDate: "2027-01",
        savedAmount: 0,
      }),
    ).toBe(false);
    expect(plan.listGoals(ws).find((goal) => goal.id === goalIds.general)?.name).toBe(
      "General goal",
    );
  });

  it("deletes goals and policies only in the given workspace", () => {
    const goal = plan.listGoals(ws).find((row) => row.name === "Linked goal")!;
    expect(plan.deleteRow("goals", other, goal.id)).toBe(false);
    expect(plan.deleteRow("goals", ws, goal.id)).toBe(true);
    expect(plan.listGoals(ws).some((row) => row.id === goal.id)).toBe(false);
    expect(plan.deleteRow("goals", ws, goal.id)).toBe(false);

    const policyId = plan.upsertPolicy(ws, {
      name: "Plan policy",
      kind: "home",
      provider: "Clal",
      monthlyPremium: 75,
    });
    expect(policyId).toBe(true);
    const stored = plan.listPolicies(ws).find((policy) => policy.name === "Plan policy")!;
    expect(plan.deleteRow("insurance_policies", other, stored.id)).toBe(false);
    expect(plan.deleteRow("insurance_policies", ws, stored.id)).toBe(true);
    expect(plan.deleteRow("insurance_policies", ws, stored.id)).toBe(false);
  });
});
