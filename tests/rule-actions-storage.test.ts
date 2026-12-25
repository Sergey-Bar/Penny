import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

let db: ReturnType<typeof import("@/server/db").getDb>;
let rules: typeof import("@/server/db/queries/rules");
let ws = 0;
let category = 0;

const row = (id: number) =>
  db
    .prepare(
      `SELECT description, memo, owner, business_share_pct AS pct, is_excluded AS excluded, kind,
              category_id AS categoryId FROM transactions WHERE id = ?`,
    )
    .get(id);
const tagsOf = (id: number) =>
  (
    db
      .prepare("SELECT tag FROM transaction_tags WHERE transaction_id = ? ORDER BY tag")
      .all(id) as { tag: string }[]
  ).map((t) => t.tag);

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-rule-store-"));
  db = (await import("@/server/db")).getDb();
  rules = await import("@/server/db/queries/rules");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  category = (
    db.prepare("SELECT id FROM categories WHERE workspace_id = ? LIMIT 1").get(ws) as { id: number }
  ).id;
  db.prepare(
    "INSERT INTO sync_runs (id, workspace_id, provider, started_at, completed_at, status, scrape_from_date) VALUES (1, ?, 'visa', '1970-01-01', '1970-01-01', 'completed', '1970-01-01')",
  ).run(ws);
});

describe("stored rules", () => {
  it("applies every action to past rows and restores them on undo", () => {
    const id = Number(
      db
        .prepare(
          `INSERT INTO transactions (workspace_id, account_number, date, processed_date, original_amount,
             original_currency, charged_amount, charged_currency, description, type, status, provider,
             sync_run_id, dedup_hash, kind)
           VALUES (?, 'x', '2026-11-10', '2026-11-10', -40, 'ILS', -40, 'ILS', 'Corner shop', 'normal',
             'completed', 'visa', 1, 'h', 'expense')`,
        )
        .run(ws).lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, 'old')",
    ).run(ws, id);
    const before = row(id);
    const { applied, undoToken } = rules.applyRuleToPastWithUndo(ws, {
      conditions: [{ field: "merchant", op: "contains", value: "corner" }],
      actions: {
        setCategory: category,
        setKind: "expense",
        addTags: ["new"],
        removeTags: ["old"],
        setOwner: "me",
        setBusinessPct: 50,
        setNote: "note",
        setPayeeName: "Shop",
        excludeFromReports: true,
      },
    });
    expect(applied).toBe(1);
    expect(row(id)).toMatchObject({
      description: "Shop",
      memo: "note",
      owner: "me",
      pct: 50,
      excluded: 1,
      categoryId: category,
    });
    expect(tagsOf(id)).toEqual(["new"]);
    rules.undoRuleApplication(ws, undoToken!);
    expect(row(id)).toEqual(before);
    expect(tagsOf(id)).toEqual(["old"]);
    expect(() => rules.undoRuleApplication(ws, undoToken!)).toThrow("expired");
  });

  it("keeps the full rule through create, update and read", () => {
    const id = rules.createRule(ws, {
      conditions: [
        { field: "account", op: "in", value: ["1", "2"] },
        { field: "categoryId", op: "equals", value: category },
      ],
      match: "any",
      actions: { setOwner: null, setNote: "n", addTags: ["t"] },
      stopOnMatch: false,
      priority: 3,
      enabled: false,
    });
    const read = () => rules.listRules(ws).find((rule) => rule.id === id);
    expect(read()).toMatchObject({
      match: "any",
      stopOnMatch: false,
      priority: 3,
      enabled: false,
      actions: { setOwner: null, setNote: "n", addTags: ["t"] },
    });
    const next = {
      conditions: [{ field: "merchant" as const, op: "empty" as const }],
      actions: { setKind: "income" as const },
    };
    expect(rules.updateRule(ws, id, next)).toBe(true);
    expect(rules.updateRule(ws, 999_999, next)).toBe(false);
    expect(read()).toMatchObject({ match: "all", kind: "income", enabled: true });
    rules.deleteRule(ws, id);
    expect(read()).toBeUndefined();
  });

  it("reads a rule saved in the old columns and refuses an unknown category", () => {
    const id = Number(
      db
        .prepare(
          "INSERT INTO rules (workspace_id, field, op, value, category_id, conditions_json, actions_json) VALUES (?, 'merchant', 'contains', 'cafe', ?, '{', '{')",
        )
        .run(ws, category).lastInsertRowid,
    );
    expect(rules.listRules(ws).find((rule) => rule.id === id)).toMatchObject({
      conditions: [{ field: "merchant", op: "contains", value: "cafe" }],
      categoryId: category,
    });
    expect(() =>
      rules.createRule(ws, {
        conditions: [{ field: "categoryId", op: "in", value: ["999999"] }],
        actions: { setKind: "expense" },
      }),
    ).toThrow("Unknown category");
  });
});
