import { beforeAll, describe, expect, it } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import type { NewRule } from "@/server/db/queries/rules";

type Q = typeof import("@/server/db/queries/rules");
let q: Q;
let db: ReturnType<typeof import("@/server/db/index").getDb>;
let ws: number;
let run: number;
let cred: number;
let cat: number;

function insertRuleRow(row: {
  field: string | null;
  op: string | null;
  value: string | null;
  categoryId: number | null;
  kind: string | null;
  conditionsJson: string | null;
  actionsJson: string | null;
  matchMode?: string;
  stopOnMatch?: number;
  priority?: number | null;
  enabled?: number;
}): number {
  return db
    .prepare(
      `INSERT INTO rules (
         workspace_id, field, op, value, category_id, kind,
         conditions_json, actions_json, match_mode, stop_on_match, priority, enabled
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      ws,
      row.field,
      row.op,
      row.value,
      row.categoryId,
      row.kind,
      row.conditionsJson,
      row.actionsJson,
      row.matchMode ?? "all",
      row.stopOnMatch ?? 1,
      row.priority ?? 0,
      row.enabled ?? 1,
    ).lastInsertRowid as number;
}

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-rules-q-"));
  db = (await import("@/server/db/index")).getDb();
  q = await import("@/server/db/queries/rules");
  const { createSyncRun } = await import("@/server/db/queries/sync-runs");
  const { insertTransactions } = await import("@/server/db/queries/transactions");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  cat = (
    db
      .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
      .get(ws) as { id: number }
  ).id;
  cred = db
    .prepare(
      "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES (?, 'isracard', 'T', x'00', x'00', x'00')",
    )
    .run(ws).lastInsertRowid as number;
  run = createSyncRun(ws, "isracard", cred, "2026-10-01");
  const base = {
    accountNumber: "1",
    type: "normal" as const,
    date: "2026-10-01T00:00:00.000Z",
    processedDate: "2026-11-10T00:00:00.000Z",
    originalCurrency: "ILS",
    status: "completed" as const,
  };
  insertTransactions(
    ws,
    [
      { ...base, originalAmount: -50, chargedAmount: -50, description: "coffee shop" },
      { ...base, originalAmount: -60, chargedAmount: -60, description: "tagonly row" },
      { ...base, originalAmount: -70, chargedAmount: -70, description: "apply-all row" },
      { ...base, originalAmount: -80, chargedAmount: -80, description: "no-rule row" },
    ],
    "isracard",
    cred,
    run,
  );
});

describe("listRules parsing and cleanup", () => {
  it("reads legacy rows, full action rows and malformed JSON", () => {
    const fresh = q.listRules(ws);
    expect(fresh).toEqual([]);

    const legacyId = insertRuleRow({
      field: "merchant",
      op: "contains",
      value: "legacy",
      categoryId: cat,
      kind: null,
      conditionsJson: null,
      actionsJson: "{bad json",
      matchMode: "any",
      stopOnMatch: 0,
      priority: null,
      enabled: 0,
    });
    const arrayFallbackId = insertRuleRow({
      field: null,
      op: null,
      value: null,
      categoryId: null,
      kind: null,
      conditionsJson: JSON.stringify({ not: "an array" }),
      actionsJson: JSON.stringify({ addTags: [], removeTags: [], setCategory: null }),
    });
    const emptyValueId = insertRuleRow({
      field: "merchant",
      op: "empty",
      value: null,
      categoryId: null,
      kind: "expense",
      conditionsJson: null,
      actionsJson: null,
      priority: 0,
    });
    const fullId = insertRuleRow({
      field: null,
      op: null,
      value: null,
      categoryId: null,
      kind: null,
      conditionsJson: JSON.stringify([
        { field: "description", op: "contains", value: "full" },
        { field: "amount", op: "gt", value: 5 },
        { field: "merchant", op: "empty" },
        { field: "merchant", op: "regex", value: "sh" },
      ]),
      actionsJson: JSON.stringify({
        setCategory: cat,
        setKind: "expense",
        addTags: ["one"],
        removeTags: ["two"],
        setOwner: "me",
        setBusinessPct: 40,
        setNote: "note",
        setPayeeName: "Payee",
        excludeFromReports: true,
        setDestination: 7,
      }),
      matchMode: "any",
      stopOnMatch: 1,
      priority: 5,
      enabled: 1,
    });

    const rules = q.listRules(ws);
    const legacy = rules.find((r) => r.id === legacyId)!;
    expect(legacy).toMatchObject({
      conditions: [{ field: "merchant", op: "contains", value: "legacy" }],
      categoryId: cat,
      match: "any",
      stopOnMatch: false,
      priority: 0,
      enabled: false,
      field: "merchant",
      op: "contains",
      value: "legacy",
    });
    const emptyValue = rules.find((r) => r.id === emptyValueId)!;
    expect(emptyValue).toMatchObject({
      conditions: [{ field: "merchant", op: "empty", value: "" }],
      kind: "expense",
      field: "merchant",
      op: "empty",
      value: "",
      priority: 0,
    });
    const fallback = rules.find((r) => r.id === arrayFallbackId)!;
    expect(fallback.conditions).toEqual([]);
    expect(fallback.actions).toEqual({});
    const full = rules.find((r) => r.id === fullId)!;
    expect(full.actions).toEqual({
      setCategory: cat,
      setKind: "expense",
      addTags: ["one"],
      removeTags: ["two"],
      setOwner: "me",
      setBusinessPct: 40,
      setNote: "note",
      setPayeeName: "Payee",
      excludeFromReports: true,
      setDestination: 7,
    });
    expect(full.field).toBeUndefined();
  });

  it("removes invalid rules whose value normalizes to nothing", () => {
    insertRuleRow({
      field: null,
      op: null,
      value: null,
      categoryId: cat,
      kind: null,
      conditionsJson: JSON.stringify([
        { field: "merchant", op: "contains", value: "." },
        { field: "account", op: "startsWith", value: ".." },
      ]),
      actionsJson: JSON.stringify({ setCategory: cat }),
    });
    const before = db.prepare("SELECT COUNT(*) AS n FROM rules WHERE workspace_id = ?").get(ws) as {
      n: number;
    };
    const rules = q.listRules(ws);
    expect(rules.some((r) => r.conditions?.some((c) => c.value === "."))).toBe(false);
    const after = db.prepare("SELECT COUNT(*) AS n FROM rules WHERE workspace_id = ?").get(ws) as {
      n: number;
    };
    expect(after.n).toBe(before.n - 1);
  });
});

describe("validateRule category references", () => {
  it("accepts categories referenced as strings and arrays", () => {
    const otherCat = db
      .prepare(
        "SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1 OFFSET 1",
      )
      .get(ws) as { id: number } | undefined;
    const second = otherCat?.id ?? cat;
    expect(() =>
      q.validateRule(ws, {
        conditions: [{ field: "categoryId", op: "equals", value: String(cat) }],
        actions: { setNote: "x" },
      }),
    ).not.toThrow();
    expect(() =>
      q.validateRule(ws, {
        conditions: [{ field: "categoryId", op: "in", value: [String(cat), String(second)] }],
        actions: { setNote: "x" },
      }),
    ).not.toThrow();
    expect(() =>
      q.validateRule(ws, {
        conditions: [{ field: "categoryId", op: "empty" }],
        actions: { setNote: "x" },
      }),
    ).not.toThrow();
  });

  it("rejects unknown categories in actions and conditions", () => {
    expect(() =>
      q.createRule(ws, {
        conditions: [{ field: "merchant", op: "contains", value: "tagonly" }],
        actions: { setCategory: 999999 },
      }),
    ).toThrow(/category/i);
    expect(() =>
      q.createRule(ws, {
        conditions: [{ field: "categoryId", op: "equals", value: "999999" }],
        actions: { setNote: "x" },
      }),
    ).toThrow(/category/i);
    expect(() =>
      q.createRule(ws, {
        conditions: [],
        actions: {},
      }),
    ).toThrow(/condition|action/i);
  });
});

describe("rule persistence branches", () => {
  it("creates rules with varied condition fields and updates them", () => {
    const descriptionRule: NewRule = {
      conditions: [{ field: "description", op: "contains", value: "desc" }],
      actions: { setNote: "n" },
      match: "all",
      stopOnMatch: true,
      priority: 0,
      enabled: true,
    };
    const id = q.createRule(ws, descriptionRule);
    expect(id).toBeGreaterThan(0);
    const descRule = q.listRules(ws).find((r) => r.id === id)!;
    expect(descRule.conditions).toEqual([{ field: "description", op: "contains", value: "desc" }]);
    expect(descRule.field).toBeUndefined();

    const emptyMerchant = q.createRule(ws, {
      conditions: [{ field: "merchant", op: "empty" }],
      actions: { setNote: "empty merchant" },
      match: "any",
      stopOnMatch: false,
      priority: undefined,
      enabled: false,
    });
    const emptyRule = q.listRules(ws).find((r) => r.id === emptyMerchant)!;
    expect(emptyRule.conditions).toEqual([{ field: "merchant", op: "empty" }]);
    expect(emptyRule).toMatchObject({
      match: "any",
      stopOnMatch: false,
      priority: 0,
      enabled: false,
    });

    const numeric = q.createRule(ws, {
      conditions: [{ field: "amount", op: "gt", value: 100 }],
      actions: { setNote: "amount" },
    });
    expect(q.listRules(ws).find((r) => r.id === numeric)).toMatchObject({
      field: "amount",
      op: "gt",
      value: "100",
    });

    expect(
      q.updateRule(ws, id, {
        conditions: [{ field: "merchant", op: "contains", value: "updated" }],
        actions: { setKind: "income" },
      }),
    ).toBe(true);
    expect(q.updateRule(ws, 999999, descriptionRule)).toBe(false);
    q.deleteRule(ws, numeric);
    expect(q.listRules(ws).some((r) => r.id === numeric)).toBe(false);
  });
});

describe("apply rules to sync run and past rows", () => {
  it("returns zero when the workspace has no rules", () => {
    const other = db.prepare("INSERT INTO workspaces (name, slug) VALUES ('Other', 'other')").run()
      .lastInsertRowid as number;
    expect(q.applyRulesToSyncRun(other, run)).toBe(0);
  });

  it("applies every action type and skips non-matching rows", async () => {
    const { setWorkspaceSetting } = await import("@/server/db/queries/settings");
    db.prepare("DELETE FROM rules WHERE workspace_id = ?").run(ws);
    q.createRule(ws, {
      conditions: [{ field: "merchant", op: "contains", value: "apply-all" }],
      actions: {
        setCategory: cat,
        setKind: "expense",
        addTags: ["tag-a"],
        removeTags: ["tag-b"],
        setOwner: "shared",
        setBusinessPct: 30,
        setNote: "memo",
        setPayeeName: "Payee",
        excludeFromReports: true,
      },
    });
    setWorkspaceSetting(ws, "categorization_mode", "review");
    expect(q.applyRulesToSyncRun(ws, run)).toBe(1);
    const row = db
      .prepare(
        `SELECT category_id AS categoryId, needs_review AS needsReview, kind, owner,
                business_share_pct AS businessPct, memo, description, is_excluded AS isExcluded
           FROM transactions WHERE description = 'Payee' AND workspace_id = ?`,
      )
      .get(ws) as Record<string, unknown>;
    expect(row).toMatchObject({
      categoryId: cat,
      needsReview: 1,
      kind: "expense",
      owner: "shared",
      businessPct: 30,
      memo: "memo",
      description: "Payee",
      isExcluded: 1,
    });
    const tags = db
      .prepare("SELECT tag FROM transaction_tags WHERE workspace_id = ? ORDER BY tag")
      .all(ws) as { tag: string }[];
    expect(tags.map((t) => t.tag)).toEqual(["tag-a"]);
    setWorkspaceSetting(ws, "categorization_mode", "hybrid");

    db.prepare("DELETE FROM rules WHERE workspace_id = ?").run(ws);
    q.createRule(ws, {
      conditions: [{ field: "merchant", op: "contains", value: "coffee" }],
      actions: { setCategory: cat, setNote: "not excluded", excludeFromReports: false },
    });
    expect(q.applyRulesToSyncRun(ws, run)).toBe(1);
    const notExcluded = db
      .prepare(
        "SELECT is_excluded AS isExcluded FROM transactions WHERE workspace_id = ? AND memo = 'not excluded'",
      )
      .get(ws) as { isExcluded: number };
    expect(notExcluded.isExcluded).toBe(0);
  });

  it("applies tag-only rules and filters blank tags", () => {
    db.prepare("DELETE FROM rules WHERE workspace_id = ?").run(ws);
    const longTag = "t".repeat(45);
    const applied = q.applyRuleToPastWithUndo(ws, {
      conditions: [{ field: "merchant", op: "contains", value: "tagonly" }],
      actions: { addTags: ["good", longTag], removeTags: [longTag] },
    });
    expect(applied.applied).toBe(1);
    const tags = db
      .prepare(
        "SELECT tag FROM transaction_tags WHERE workspace_id = ? AND transaction_id IN (SELECT id FROM transactions WHERE description = 'tagonly row')",
      )
      .all(ws) as { tag: string }[];
    expect(tags.map((t) => t.tag)).toEqual(["good"]);
  });
});

describe("preview and applyRuleToPast", () => {
  it("previews matching rows, applies past rows and skips non-matches", () => {
    const matching: NewRule = {
      conditions: [{ field: "merchant", op: "contains", value: "no-rule" }],
      actions: { setNote: "previewed" },
    };
    const preview = q.previewRule(ws, matching);
    expect(preview.count).toBeGreaterThan(0);
    expect(preview.sample.length).toBeGreaterThan(0);
    expect(preview.sample.length).toBeLessThanOrEqual(5);
    expect(q.applyRuleToPast(ws, matching)).toBeGreaterThan(0);

    const unmatched: NewRule = {
      conditions: [{ field: "merchant", op: "contains", value: "no-such-merchant" }],
      actions: { setNote: "none" },
    };
    expect(q.applyRuleToPastWithUndo(ws, unmatched)).toEqual({ applied: 0, undoToken: null });
  });
});

describe("undoRuleApplication branches", () => {
  it("restores snapshots with present and missing optional fields", () => {
    const tx = db
      .prepare(
        "SELECT id FROM transactions WHERE workspace_id = ? AND description = 'coffee shop' LIMIT 1",
      )
      .get(ws) as { id: number };
    db.prepare(
      "UPDATE transactions SET owner = 'me', business_share_pct = 20, memo = 'm', memo_source = 'user', description_source = 'user', is_excluded = 1 WHERE id = ?",
    ).run(tx.id);
    db.prepare(
      "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, 'kept')",
    ).run(ws, tx.id);
    const token = "undo-token-crafted";
    db.prepare(
      "INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES (?, ?, ?)",
    ).run(
      token,
      ws,
      JSON.stringify({
        rows: [
          {
            id: tx.id,
            categoryId: null,
            categorySource: null,
            categoryOrigin: "merchant",
            needsReview: 0,
            kind: "expense",
            owner: "me",
            businessPct: 20,
            memo: "m",
            memoSource: "user",
            description: "coffee shop",
            descriptionSource: "user",
            isExcluded: 1,
            tags: ["kept"],
          },
        ],
      }),
    );
    q.undoRuleApplication(ws, token);
    const restored = db
      .prepare(
        "SELECT owner, business_share_pct AS pct, memo, is_excluded AS ex FROM transactions WHERE id = ?",
      )
      .get(tx.id) as Record<string, unknown>;
    expect(restored).toMatchObject({ owner: "me", pct: 20, memo: "m", ex: 1 });

    const sparseToken = "undo-token-sparse";
    db.prepare(
      "INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES (?, ?, ?)",
    ).run(
      sparseToken,
      ws,
      JSON.stringify({
        rows: [
          {
            id: tx.id,
            categoryId: null,
            categorySource: null,
            categoryOrigin: "merchant",
            needsReview: 0,
            kind: "expense",
            owner: null,
            businessPct: null,
            memo: null,
            memoSource: null,
            description: "coffee shop",
            descriptionSource: null,
            isExcluded: null,
          },
        ],
      }),
    );
    q.undoRuleApplication(ws, sparseToken);
    const sparse = db
      .prepare(
        "SELECT owner, business_share_pct AS pct, memo_source AS memoSource, description_source AS descriptionSource, is_excluded AS ex FROM transactions WHERE id = ?",
      )
      .get(tx.id) as Record<string, unknown>;
    expect(sparse).toMatchObject({
      owner: null,
      pct: 0,
      memoSource: "bank",
      descriptionSource: "bank",
      ex: 0,
    });
    expect(() => q.undoRuleApplication(ws, "missing")).toThrow(/Undo expired/);
  });
});
