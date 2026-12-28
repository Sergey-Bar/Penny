import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { applyRules, isSafeRegex, type Rule } from "@/server/rules/engine";

const txn = { description: "Supermarket Tel Aviv 12", chargedAmount: -250, accountNumber: "1234" };
const rule = (patch: Partial<Rule>): Rule => ({ id: 1, conditions: [], actions: {}, ...patch });

describe("rules v2 engine", () => {
  it("matches AND conditions and merges three actions into one patch", () => {
    const hit = applyRules(txn, [
      rule({
        id: 1,
        conditions: [
          { field: "merchant", op: "contains", value: "supermarket" },
          { field: "amount", op: "gte", value: 200 },
        ],
        actions: {
          setCategory: 4,
          addTags: ["groceries", "weekly"],
          setOwner: "shared",
        },
      }),
    ]);
    expect(hit).toEqual({
      categoryId: 4,
      addTags: ["groceries", "weekly"],
      owner: "shared",
    });
  });

  it("matches any condition and supports empty/notEmpty, in, categoryId and kind", () => {
    expect(
      applyRules(txn, [
        rule({
          match: "any",
          conditions: [
            { field: "kind", op: "equals", value: "income" },
            { field: "categoryId", op: "in", value: ["3", "4"] },
          ],
          actions: { setNote: "matched" },
        }),
      ]),
    ).toBeNull();
    expect(
      applyRules({ ...txn, categoryId: 4, kind: "expense" }, [
        rule({
          match: "any",
          conditions: [
            { field: "kind", op: "equals", value: "income" },
            { field: "categoryId", op: "in", value: ["3", "4"] },
          ],
          actions: { setNote: "matched" },
        }),
      ]),
    ).toEqual({ note: "matched" });
    expect(
      applyRules({ ...txn, description: "   " }, [
        rule({
          conditions: [{ field: "description", op: "empty" }],
          actions: { addTags: ["empty"] },
        }),
      ]),
    ).toEqual({ addTags: ["empty"] });
  });

  it("supports description, account, startsWith and lte", () => {
    expect(
      applyRules({ ...txn, description: "Salary January", kind: "income" }, [
        rule({
          conditions: [
            { field: "description", op: "startsWith", value: "salary" },
            { field: "account", op: "equals", value: "1234" },
            { field: "amount", op: "lte", value: 250 },
          ],
          actions: { addTags: ["salary"] },
        }),
      ]),
    ).toEqual({ addTags: ["salary"] });
  });

  it("merges matching rules when stopOnMatch is false and stops otherwise", () => {
    const rules: Rule[] = [
      rule({
        id: 1,
        conditions: [{ field: "merchant", op: "contains", value: "supermarket" }],
        actions: { addTags: ["a"], setBusinessPct: 20 },
        stopOnMatch: false,
      }),
      rule({
        id: 2,
        conditions: [{ field: "amount", op: "gt", value: 100 }],
        actions: { addTags: ["b"], removeTags: ["a"], setNote: "note", setPayeeName: "Shop" },
        stopOnMatch: false,
      }),
      rule({
        id: 3,
        conditions: [{ field: "merchant", op: "contains", value: "express" }],
        actions: { excludeFromReports: true },
      }),
    ];
    expect(applyRules(txn, rules)).toEqual({
      addTags: ["a", "b"],
      removeTags: ["a"],
      businessPct: 20,
      note: "note",
      payeeName: "Shop",
    });
    expect(
      applyRules(txn, [
        rule({
          id: 1,
          priority: 5,
          conditions: [{ field: "merchant", op: "contains", value: "supermarket" }],
          actions: { addTags: ["first"] },
        }),
        rule({
          id: 2,
          priority: 1,
          conditions: [{ field: "merchant", op: "contains", value: "supermarket" }],
          actions: { addTags: ["earlier"] },
        }),
      ]),
    ).toEqual({ addTags: ["earlier"] });
  });

  it("applies owner, business, note, payee and hide-from-reports actions", () => {
    expect(
      applyRules(txn, [
        rule({
          conditions: [{ field: "merchant", op: "equals", value: "supermarket tel aviv" }],
          actions: {
            setOwner: "alice",
            setBusinessPct: 50,
            setNote: "split with team",
            setPayeeName: "Supermarket",
            excludeFromReports: true,
          },
        }),
      ]),
    ).toEqual({
      owner: "alice",
      businessPct: 50,
      note: "split with team",
      payeeName: "Supermarket",
      excludeFromReports: true,
    });
  });

  it("keeps regex safe with boundary and length checks", () => {
    expect(isSafeRegex("^shop.*")).toBe(true);
    expect(isSafeRegex("a".repeat(101))).toBe(false);
    const nestedAlternation = ["(a", "|a)*$"].join("");
    const nestedQuantifier = ["(a+", ")+$"].join("");
    expect(isSafeRegex(nestedAlternation)).toBe(false);
    expect(isSafeRegex(nestedQuantifier)).toBe(false);
    expect(isSafeRegex("(")).toBe(false);
    expect(
      applyRules(txn, [
        rule({
          conditions: [{ field: "merchant", op: "regex", value: "super.*" }],
          actions: { addTags: ["regex"] },
        }),
      ]),
    ).toEqual({ addTags: ["regex"] });
  });

  it("ignores disabled rules and invalid legacy values", () => {
    expect(
      applyRules(txn, [
        rule({
          enabled: false,
          conditions: [{ field: "merchant", op: "contains", value: "supermarket" }],
          actions: { addTags: ["x"] },
        }),
      ]),
    ).toBeNull();
    expect(
      applyRules(txn, [
        rule({
          conditions: [{ field: "merchant", op: "contains", value: "." }],
          actions: { addTags: ["x"] },
        }),
      ]),
    ).toBeNull();
  });
});

type Q = typeof import("@/server/db/queries/rules");
let q: Q;
let db: ReturnType<typeof import("@/server/db/index").getDb>;
let ws: number;
let run: number;
let cred: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-rules-v2-"));
  db = (await import("@/server/db/index")).getDb();
  q = await import("@/server/db/queries/rules");
  const { createSyncRun } = await import("@/server/db/queries/sync-runs");
  const { insertTransactions } = await import("@/server/db/queries/transactions");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  cred = db
    .prepare(
      "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES (?, 'isracard', 'T', x'00', x'00', x'00')",
    )
    .run(ws).lastInsertRowid as number;
  run = createSyncRun(ws, "isracard", cred, "2026-10-01");
  const base = {
    accountNumber: "1234",
    type: "normal" as const,
    date: "2026-10-01T00:00:00.000Z",
    processedDate: "2026-11-10T00:00:00.000Z",
    originalCurrency: "ILS",
    status: "completed" as const,
  };
  insertTransactions(
    ws,
    [
      { ...base, originalAmount: -250, chargedAmount: -250, description: "SUPERMARKET TLV 55" },
      { ...base, originalAmount: -20, chargedAmount: -20, description: "SMALL SHOP" },
    ],
    "isracard",
    cred,
    run,
  );
});

describe("rules v2 persistence, sync, past apply and undo", () => {
  it("stores conditions and actions and applies them on sync", () => {
    const cat = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
        .get(ws) as { id: number }
    ).id;
    q.createRule(ws, {
      conditions: [
        { field: "merchant", op: "contains", value: "supermarket" },
        { field: "amount", op: "gte", value: 100 },
      ],
      match: "all",
      actions: {
        setCategory: cat,
        addTags: ["groceries", "weekly"],
        setOwner: "alice",
        setBusinessPct: 25,
        setNote: "team lunch",
        setPayeeName: "Supermarket",
        excludeFromReports: true,
      },
      stopOnMatch: true,
    });
    expect(q.applyRulesToSyncRun(ws, run)).toBe(1);
    const row = db
      .prepare(
        `SELECT category_id AS categoryId, owner, business_share_pct AS businessPct,
                memo, description, is_excluded AS isExcluded, category_origin AS categoryOrigin
           FROM transactions WHERE description = 'Supermarket' AND workspace_id = ?`,
      )
      .get(ws) as {
      categoryId: number;
      owner: string;
      businessPct: number;
      memo: string;
      description: string;
      isExcluded: number;
      categoryOrigin: string;
    };
    expect(row).toMatchObject({
      categoryId: cat,
      owner: "alice",
      businessPct: 25,
      memo: "team lunch",
      description: "Supermarket",
      isExcluded: 1,
      categoryOrigin: "rule",
    });
    const tags = (
      db
        .prepare(
          "SELECT tag FROM transaction_tags WHERE workspace_id = ? AND transaction_id = (SELECT id FROM transactions WHERE description = 'Supermarket' AND workspace_id = ?)",
        )
        .all(ws, ws) as { tag: string }[]
    ).map((t) => t.tag);
    expect(tags.sort()).toEqual(["groceries", "weekly"]);
  });

  it("previews, applies to past rows and undo restores every field and tag", () => {
    const cat = (
      db
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
        .get(ws) as { id: number }
    ).id;
    const newRule = {
      conditions: [{ field: "merchant" as const, op: "contains" as const, value: "small shop" }],
      actions: {
        setCategory: cat,
        addTags: ["retro"],
        setNote: "past",
        setBusinessPct: 10,
        setOwner: "bob",
        excludeFromReports: true,
      },
    };
    expect(q.previewRule(ws, newRule)).toMatchObject({ count: 1 });
    const { applied, undoToken } = q.applyRuleToPastWithUndo(ws, newRule);
    expect(applied).toBe(1);
    expect(undoToken).not.toBeNull();
    const target = db
      .prepare(
        "SELECT id, memo, owner, business_share_pct AS businessPct, is_excluded AS isExcluded FROM transactions WHERE description = 'SMALL SHOP' AND workspace_id = ?",
      )
      .get(ws) as {
      id: number;
      memo: string;
      owner: string;
      businessPct: number;
      isExcluded: number;
    };
    expect(target).toMatchObject({ memo: "past", owner: "bob", businessPct: 10, isExcluded: 1 });
    expect(
      db
        .prepare(
          "SELECT 1 FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ? AND tag = 'retro'",
        )
        .get(ws, target.id),
    ).toBeTruthy();
    q.undoRuleApplication(ws, undoToken!);
    const restored = db
      .prepare(
        "SELECT memo, owner, business_share_pct AS businessPct, is_excluded AS isExcluded FROM transactions WHERE id = ?",
      )
      .get(target.id) as {
      memo: string | null;
      owner: string | null;
      businessPct: number;
      isExcluded: number;
    };
    expect(restored).toMatchObject({ memo: null, owner: null, businessPct: 0, isExcluded: 0 });
    expect(
      db
        .prepare(
          "SELECT 1 FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ? AND tag = 'retro'",
        )
        .get(ws, target.id),
    ).toBeFalsy();
  });

  it("does not overwrite a transaction the user categorized by hand", () => {
    db.prepare(
      "UPDATE transactions SET category_source = 'user' WHERE description = 'SUPERMARKET TLV 55' AND workspace_id = ?",
    ).run(ws);
    const count = q.previewRule(ws, {
      conditions: [{ field: "merchant", op: "contains", value: "supermarket" }],
      actions: { addTags: ["manual-skip"] },
    }).count;
    expect(count).toBe(0);
  });
});
