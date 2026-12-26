import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-planned-"));

import {
  createPgClient,
  deletePlannedItem,
  getPlannedPayload,
  linkPlannedItem,
  listHouseholdMembers,
  matchPlanned,
  PlannedError,
  rejectPlannedCandidate,
  runPostgresMigrations,
  savePlannedItem,
  setPlannedStatus,
  unlinkPlannedItem,
  type PlannedInput,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

const TODAY = "2026-02-20";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let planned: typeof import("@/server/db/queries/planned");
let ws = 0;
let categoryId = 0;

function insertTransaction(
  db: Database.Database,
  runId: number,
  input: {
    account: string;
    provider: string;
    date: string;
    processedDate: string;
    amount: number;
    description: string;
    hash: string;
  },
): number {
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind)
         VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', ?, ?, ?, 'expense')`,
      )
      .run(
        ws,
        input.account,
        input.date,
        input.processedDate,
        -input.amount,
        -input.amount,
        input.description,
        input.provider,
        runId,
        input.hash,
      ).lastInsertRowid,
  );
}

function createPlanned(input: Partial<PlannedInput> = {}): number {
  return planned.upsertPlanned(ws, {
    description: "Insurance",
    amount: 250,
    date: "2026-02-10",
    account: "1001",
    installments: 1,
    matchPattern: "insurance",
    categoryId,
    owner: "p1",
    notes: null,
    ...input,
  })!;
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Planned v3").id;
  categoryId = Number(
    (
      sqlite
        .prepare(
          "SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' AND parent_id IS NULL LIMIT 1",
        )
        .get(ws) as { id: number }
    ).id,
  );
  sqlite
    .prepare("INSERT INTO workspace_settings (workspace_id, key, value) VALUES (?, 'household', ?)")
    .run(ws, JSON.stringify({ members: [{ id: "p1", name: "Dana", kind: "adult" }] }));
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  const bankTxn = insertTransaction(sqlite, runId, {
    account: "1001",
    provider: "leumi",
    date: "2026-02-10",
    processedDate: "2026-02-10",
    amount: 250,
    description: "Planned charge",
    hash: "planned-bank-1",
  });
  insertTransaction(sqlite, runId, {
    account: "2001",
    provider: "max",
    date: "2026-01-20",
    processedDate: "2026-02-10",
    amount: 500,
    description: "Card history",
    hash: "planned-card-1",
  });
  const cardCandidate = insertTransaction(sqlite, runId, {
    account: "2001",
    provider: "max",
    date: "2026-02-14",
    processedDate: "2026-02-14",
    amount: 300,
    description: "Planned card",
    hash: "planned-card-2",
  });
  createPlanned();
  createPlanned({
    description: "Card purchase",
    amount: 300,
    date: "2026-02-15",
    account: "2001",
    installments: 2,
    matchPattern: "planned card",
  });
  createPlanned({
    description: "Old manual",
    amount: 90,
    date: "2026-01-01",
    account: null,
    matchPattern: null,
  });
  createPlanned({ description: "Cancelled", status: "cancelled" });
  const matched = createPlanned({ description: "Matched", amount: 250, date: "2026-02-10" });
  planned.linkPlanned(ws, matched, bankTxn);
  planned.rejectCandidate(ws, createPlanned({ description: "Rejected" }), cardCandidate);
}

describe("v3 planned parity and writes", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_planned_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    planned = await import("@/server/db/queries/planned");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:planned-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy payload for every item, payment, candidate and total", async () => {
    const expected = await planned.plannedPayload(ws, TODAY, 10);
    const actual = await getPlannedPayload(client, String(ws), { today: TODAY, billingDay: 10 });
    expect(actual).toEqual(expected);
  });

  it("lists the household members used by the owner picker", async () => {
    expect(await listHouseholdMembers(client, String(ws))).toEqual([{ id: "p1", name: "Dana" }]);
  });

  it("creates, updates, cancels and deletes with one audit entry per mutation", async () => {
    const id = await savePlannedItem(client, String(ws), {
      description: "New sofa",
      amount: 123.45,
      date: "2026-03-01",
      account: "1001",
      installments: 1,
      matchPattern: "sofa",
      categoryId,
      owner: "p1",
      notes: "living room",
    });
    let payload = await getPlannedPayload(client, String(ws), { today: TODAY, billingDay: 10 });
    expect(payload.items.find((item) => item.id === id)).toMatchObject({
      description: "New sofa",
      amount: 123.45,
      accountKind: "bank",
      owner: "p1",
    });
    const createAudit = await client.all<{ action: string; after_json: unknown }>(
      "SELECT action, after_json FROM audit_log WHERE workspace_id = $1 AND entity_type = 'planned_items' AND entity_id = $2",
      [String(ws), String(id)],
    );
    expect(createAudit).toHaveLength(1);
    expect(createAudit[0].action).toBe("planned.create");

    await savePlannedItem(client, String(ws), {
      id,
      description: "New sofa",
      amount: 150,
      date: "2026-03-02",
      account: "2001",
      installments: 2,
      matchPattern: "sofa",
      categoryId,
      owner: "shared",
      notes: null,
    });
    payload = await getPlannedPayload(client, String(ws), { today: TODAY, billingDay: 10 });
    expect(payload.items.find((item) => item.id === id)).toMatchObject({
      amount: 150,
      accountKind: "card",
      installments: 2,
      owner: "shared",
    });
    const updateAudit = await client.all<{
      action: string;
      before_json: unknown;
      after_json: unknown;
    }>(
      "SELECT action, before_json, after_json FROM audit_log WHERE workspace_id = $1 AND entity_type = 'planned_items' AND entity_id = $2 ORDER BY id",
      [String(ws), String(id)],
    );
    expect(updateAudit.map((row) => row.action)).toEqual(["planned.create", "planned.update"]);
    expect(updateAudit[1].before_json).toMatchObject({ amount: "123.45" });

    expect(await setPlannedStatus(client, String(ws), id, "cancelled")).toBe(true);
    expect(await deletePlannedItem(client, String(ws), id)).toBe(true);
    expect(await deletePlannedItem(client, String(ws), id)).toBe(false);
    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'planned_items' AND entity_id = $2 ORDER BY id",
        [String(ws), String(id)],
      )
    ).map((row) => row.action);
    expect(actions).toEqual([
      "planned.create",
      "planned.update",
      "planned.status",
      "planned.delete",
    ]);
  });

  it("rejects an unknown account, category or owner without writing", async () => {
    await expect(
      savePlannedItem(client, String(ws), {
        description: "Bad",
        amount: 10,
        date: "2026-03-01",
        account: "9999",
        installments: 1,
        matchPattern: null,
        categoryId: null,
        owner: null,
        notes: null,
      }),
    ).rejects.toMatchObject({ code: "unknown-account" });
    await expect(
      savePlannedItem(client, String(ws), {
        description: "Bad",
        amount: 10,
        date: "2026-03-01",
        account: null,
        installments: 1,
        matchPattern: null,
        categoryId: 999999,
        owner: null,
        notes: null,
      }),
    ).rejects.toMatchObject({ code: "unknown-category" });
    await expect(
      savePlannedItem(client, String(ws), {
        description: "Bad",
        amount: 10,
        date: "2026-03-01",
        account: null,
        installments: 1,
        matchPattern: null,
        categoryId: null,
        owner: "nobody",
        notes: null,
      }),
    ).rejects.toMatchObject({ code: "invalid-owner" });
  });

  it("links a real charge, moves category/owner/notes and unlinks with audit", async () => {
    const txn = await client.get<{ id: string }>(
      "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND description = 'Planned charge'",
      [String(ws)],
    );
    const id = await savePlannedItem(client, String(ws), {
      description: "Link me",
      amount: 250,
      date: "2026-02-10",
      account: "1001",
      installments: 1,
      matchPattern: "planned",
      categoryId,
      owner: "p1",
      notes: "moved",
    });
    expect(await linkPlannedItem(client, String(ws), id, Number(txn!.id))).toBe(true);
    const linked = await client.get<{
      status: string;
      category_id: string;
      owner: string;
      memo: string;
    }>(
      "SELECT p.status, t.category_id::text AS category_id, t.owner, t.memo FROM planned_items p JOIN transactions t ON t.workspace_id = p.workspace_id AND t.id = p.matched_txn_id WHERE p.workspace_id = $1 AND p.id = $2",
      [String(ws), id],
    );
    expect(linked).toMatchObject({
      status: "matched",
      category_id: String(categoryId),
      owner: "p1",
      memo: "moved",
    });

    expect(await unlinkPlannedItem(client, String(ws), id)).toBe(true);
    const unlinked = await client.get<{ status: string; matched_txn_id: string | null }>(
      "SELECT status, matched_txn_id::text AS matched_txn_id FROM planned_items WHERE workspace_id = $1 AND id = $2",
      [String(ws), id],
    );
    expect(unlinked).toEqual({ status: "planned", matched_txn_id: null });
    const actions = (
      await client.all<{ action: string }>(
        "SELECT action FROM audit_log WHERE workspace_id = $1 AND entity_type = 'planned_items' AND entity_id = $2 ORDER BY id",
        [String(ws), String(id)],
      )
    ).map((row) => row.action);
    expect(actions).toEqual(["planned.create", "planned.link", "planned.unlink"]);
  });

  it("rejects a candidate and matches a unique remaining charge", async () => {
    const card = await client.get<{ id: string }>(
      "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND description = 'Planned card'",
      [String(ws)],
    );
    const id = await savePlannedItem(client, String(ws), {
      description: "Reject me",
      amount: 300,
      date: "2026-02-15",
      account: "2001",
      installments: 1,
      matchPattern: "planned card",
      categoryId: null,
      owner: null,
      notes: null,
    });
    expect(await rejectPlannedCandidate(client, String(ws), id, Number(card!.id))).toBe(true);
    let payload = await getPlannedPayload(client, String(ws), { today: TODAY, billingDay: 10 });
    expect(payload.items.find((item) => item.id === id)?.candidates).toEqual([]);

    const result = await matchPlanned(client, String(ws), { today: TODAY });
    expect(result.matched + result.ambiguous).toBeGreaterThan(0);
    payload = await getPlannedPayload(client, String(ws), { today: TODAY, billingDay: 10 });
    expect(payload.items.some((item) => item.status === "matched")).toBe(true);
    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'planned.match' ORDER BY id DESC LIMIT 1",
      [String(ws)],
    );
    expect(audit?.action).toBe("planned.match");
  });

  it("errors cleanly for an invalid status and an unknown workspace stays empty", async () => {
    const id = await savePlannedItem(client, String(ws), {
      description: "Status",
      amount: 10,
      date: "2026-03-01",
      account: null,
      installments: 1,
      matchPattern: null,
      categoryId: null,
      owner: null,
      notes: null,
    });
    await expect(setPlannedStatus(client, String(ws), id, "nope" as never)).rejects.toBeInstanceOf(
      PlannedError,
    );
    const empty = await getPlannedPayload(client, "999999", { today: TODAY });
    expect(empty.items).toEqual([]);
    expect(empty.accounts).toEqual([]);
    expect(empty.totals).toEqual({ planned: 0, matched: 0, overdue: 0, upcoming: 0 });
  });
});
