import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  provider: null as null | {
    categorize: (
      rows: { description: string }[],
      categories: { name: string }[],
    ) => Promise<{ index: number; categoryName: string; confidence: number | null }[]>;
  },
  ollama: { ok: true, error: undefined as string | undefined } as {
    ok: boolean;
    error?: string;
  },
}));
vi.mock("@/server/ai/factory", () => ({ createAIProvider: () => fake.provider }));
vi.mock("@/server/ai/ollama-manager", () => ({
  ensureOllamaRunning: async () => fake.ollama,
}));

import { getDb } from "@/server/db";
import { setGlobalSetting, setWorkspaceSetting } from "@/server/db/queries/settings";
import { categorizeWithAI } from "@/server/sync/ai-categorize";

function reset() {
  const db = getDb();
  db.prepare("DELETE FROM transaction_allocations").run();
  db.prepare("DELETE FROM transactions").run();
  db.prepare("DELETE FROM sync_runs").run();
  db.prepare("DELETE FROM bank_credentials").run();
  const credential = Number(
    db
      .prepare(
        `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
         VALUES (1, 'leumi', 'Leumi', X'00', X'00', X'00')`,
      )
      .run().lastInsertRowid,
  );
  const run = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, 'leumi', ?, datetime('now'), 'completed', '2026-01-01')`,
      )
      .run(credential).lastInsertRowid,
  );
  db.prepare(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash, kind)
     VALUES (1, '123', '2026-01-01', '2026-01-01', -50, 'ILS', -50, 'ILS', 'Mystery Shop',
       'normal', 'completed', 'leumi', ?, 'ai-1', 'expense')`,
  ).run(run);
  fake.provider = null;
  fake.ollama = { ok: true };
  setWorkspaceSetting(1, "categorization_mode", "hybrid");
}

beforeEach(reset);

describe("AI categorization lane", () => {
  it("does nothing when no provider is configured", async () => {
    setGlobalSetting("ai_provider", "none");
    expect(await categorizeWithAI(1)).toEqual({ categorized: 0, warning: null });
  });

  it("applies confident mappings with origin, confidence and reasons", async () => {
    setGlobalSetting("ai_provider", "claude");
    fake.provider = {
      categorize: async (rows) =>
        rows.map((_, index) => ({ index, categoryName: "Groceries", confidence: 9 })),
    };
    const result = await categorizeWithAI(1);
    expect(result.categorized).toBe(1);
    const row = getDb()
      .prepare(
        "SELECT category_id, category_origin AS origin, category_confidence AS confidence, category_reasons_json AS reasons FROM transactions",
      )
      .get() as {
      category_id: number;
      origin: string;
      confidence: number;
      reasons: string;
    };
    expect(row.category_id).toBeGreaterThan(0);
    expect(row.origin).toBe("ai");
    expect(row.confidence).toBe(9);
    expect(JSON.parse(row.reasons)).toEqual([{ code: "aiSuggested" }]);
    const review = getDb()
      .prepare("SELECT needs_review AS needsReview FROM transactions")
      .get() as { needsReview: number };
    // Hybrid never lets the model write unseen: even a confident result waits in Review.
    expect(review.needsReview).toBe(1);
  });

  it("matches the model's category name case-insensitively", async () => {
    setGlobalSetting("ai_provider", "claude");
    fake.provider = {
      categorize: async (rows) =>
        rows.map((_, index) => ({ index, categoryName: "groceries", confidence: 7 })),
    };
    const result = await categorizeWithAI(1);
    expect(result.categorized).toBe(1);
    const row = getDb().prepare("SELECT category_id FROM transactions").get() as {
      category_id: number | null;
    };
    expect(row.category_id).toBeGreaterThan(0);
  });

  it("flags low-confidence suggestions for review", async () => {
    setGlobalSetting("ai_provider", "claude");
    fake.provider = {
      categorize: async (rows) =>
        rows.map((_, index) => ({ index, categoryName: "Groceries", confidence: 2 })),
    };
    await categorizeWithAI(1);
    const row = getDb().prepare("SELECT needs_review AS needsReview FROM transactions").get() as {
      needsReview: number;
    };
    expect(row.needsReview).toBe(1);
  });

  it("queues every AI result in review mode", async () => {
    setGlobalSetting("ai_provider", "claude");
    setWorkspaceSetting(1, "categorization_mode", "review");
    fake.provider = {
      categorize: async (rows) =>
        rows.map((_, index) => ({ index, categoryName: "Groceries", confidence: 9 })),
    };
    await categorizeWithAI(1);
    const row = getDb().prepare("SELECT needs_review AS needsReview FROM transactions").get() as {
      needsReview: number;
    };
    expect(row.needsReview).toBe(1);
  });

  it("writes a confident AI result without review in auto mode", async () => {
    setGlobalSetting("ai_provider", "claude");
    setWorkspaceSetting(1, "categorization_mode", "auto");
    fake.provider = {
      categorize: async (rows) =>
        rows.map((_, index) => ({ index, categoryName: "Groceries", confidence: 9 })),
    };
    await categorizeWithAI(1);
    const row = getDb().prepare("SELECT needs_review AS needsReview FROM transactions").get() as {
      needsReview: number;
    };
    expect(row.needsReview).toBe(0);
    setWorkspaceSetting(1, "categorization_mode", "hybrid");
  });

  it("sends only description, amount, currency and memo to the provider", async () => {
    setGlobalSetting("ai_provider", "claude");
    let seen: Record<string, unknown>[] = [];
    fake.provider = {
      categorize: async (rows) => {
        seen = rows as unknown as Record<string, unknown>[];
        return [];
      },
    };
    await categorizeWithAI(1);
    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0]!).sort()).toEqual(["amount", "currency", "description", "memo"]);
    expect(seen[0]).toMatchObject({
      description: "Mystery Shop",
      amount: -50,
      currency: "ILS",
      memo: null,
    });
  });

  it("returns an Ollama warning instead of throwing", async () => {
    setGlobalSetting("ai_provider", "ollama");
    fake.provider = { categorize: async () => [] };
    fake.ollama = { ok: false, error: "offline" };
    expect(await categorizeWithAI(1)).toEqual({ categorized: 0, warning: "offline" });
  });

  it("captures a provider failure as a warning", async () => {
    setGlobalSetting("ai_provider", "claude");
    fake.provider = {
      categorize: async () => {
        throw new Error("model exploded");
      },
    };
    const result = await categorizeWithAI(1);
    expect(result.categorized).toBe(0);
    expect(result.warning).toContain("model exploded");
  });
});

it("keeps prior review flags even on confident matches in auto mode", async () => {
  setWorkspaceSetting(1, "categorization_mode", "auto");
  getDb().prepare("UPDATE transactions SET needs_review = 1").run();
  fake.provider = {
    categorize: async () => [{ index: 0, categoryName: "Groceries", confidence: 9 }],
  };
  expect((await categorizeWithAI(1)).categorized).toBe(1);
  expect(getDb().prepare("SELECT needs_review FROM transactions").pluck().get()).toBe(1);
});

it("skips a split added while a suggestion is in flight, including review and count", async () => {
  const db = getDb();
  fake.provider = {
    categorize: async () => {
      db.prepare(
        `INSERT INTO transaction_allocations(transaction_id, position, amount_cents)
                  SELECT id, 1, 5000 FROM transactions`,
      ).run();
      return [{ index: 0, categoryName: "Groceries", confidence: 2 }];
    },
  };
  expect(await categorizeWithAI(1)).toEqual({ categorized: 0, warning: null });
  expect(db.prepare("SELECT category_id, needs_review FROM transactions").get()).toEqual({
    category_id: null,
    needs_review: 0,
  });
  expect(db.prepare("SELECT amount_cents FROM transaction_allocations").pluck().all()).toEqual([
    5000,
  ]);
});
