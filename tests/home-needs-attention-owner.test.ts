import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
let home: typeof import("@/server/db/queries/home");
let runWithOwner: typeof import("@/server/lib/owner-scope").runWithOwner;
const workspaceId = 1;
const syncRunId = 1;

async function addTransaction(opts: {
  owner: string | null;
  account: string;
  description: string;
  needsReview?: boolean;
  aiConfidence?: number | null;
  categorySource?: string | null;
  sequence: number;
}) {
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, owner, needs_review, ai_confidence, category_source)
     VALUES ($1, $2, '2026-05-10', '2026-05-10', -100, 'ILS', -100, 'ILS', $3, 'normal', 'completed',
       'manual', $4, $5, 'expense', $6, $7, $8, $9)`,
    [
      workspaceId,
      opts.account,
      opts.description,
      syncRunId,
      `owner-test-${opts.sequence}`,
      opts.owner,
      opts.needsReview === true,
      opts.aiConfidence ?? null,
      opts.categorySource ?? null,
    ],
  );
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_home_owner");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  home = await import("@/server/db/queries/home");
  ({ runWithOwner } = await import("@/server/lib/owner-scope"));
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Owner', 'owner')", [
    workspaceId,
  ]);
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, $2, 'manual', now(), 'completed', '2026-05-01')`,
    [syncRunId, workspaceId],
  );

  await addTransaction({ owner: "alice", account: "A1", description: "Alice food", sequence: 1 });
  await addTransaction({ owner: "bob", account: "B1", description: "Bob food", sequence: 2 });
  await addTransaction({ owner: null, account: "A1", description: "Shared fallback", sequence: 3 });
  await addTransaction({ owner: "bob", account: "B1", description: "Bob food 2", sequence: 4 });
  await addTransaction({
    owner: "alice",
    account: "A1",
    description: "Alice flagged",
    needsReview: true,
    sequence: 5,
  });
  await addTransaction({
    owner: "bob",
    account: "B1",
    description: "Bob AI",
    aiConfidence: 2,
    categorySource: "ai",
    sequence: 6,
  });
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("home needs-attention counts honour the owner scope", () => {
  it("counts the whole workspace without a scope", async () => {
    expect(await home.getNeedsAttentionCounts(workspaceId)).toEqual({
      uncategorized: 6,
      lowConfidence: 1,
      flagged: 1,
    });
  });

  it("counts only the selected member when scoped", async () => {
    const counts = await runWithOwner({ id: "alice", accounts: [] }, () =>
      home.getNeedsAttentionCounts(workspaceId),
    );
    expect(counts).toEqual({ uncategorized: 2, lowConfidence: 0, flagged: 1 });
  });

  it("includes shared rows that fall back to one of the member's accounts", async () => {
    const counts = await runWithOwner({ id: "carol", accounts: ["A1"] }, () =>
      home.getNeedsAttentionCounts(workspaceId),
    );
    expect(counts.uncategorized).toBe(1);
  });

  it("does not leak another member's rows", async () => {
    const counts = await runWithOwner({ id: "alice", accounts: [] }, () =>
      home.getNeedsAttentionCounts(workspaceId),
    );
    expect(counts.uncategorized).toBe(2);
    expect(counts.lowConfidence).toBe(0);
  });
});
