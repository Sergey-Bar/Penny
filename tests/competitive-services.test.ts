import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases, requireV3Database } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: ReturnType<typeof import("@/server/db/index").getDb>;
let destinations: typeof import("@/server/finance/destinations");
let tokens: typeof import("@/server/auth/api-tokens");
let webhooks: typeof import("@/server/webhooks/service");
let watchOnly: typeof import("@/server/crypto/watch-only");
let ws: number;
let testDb: TestDatabase;
const envBackup = {
  url: process.env.PENNY_DATABASE_URL,
  appUrl: process.env.PENNY_DATABASE_APP_URL,
};

function addTxn(description: string, amount: number): number {
  return db
    .prepare(
      `INSERT INTO transactions (workspace_id, account_number, date, processed_date, original_amount,
         original_currency, charged_amount, charged_currency, description, type, status, provider,
         sync_run_id, dedup_hash, kind, flow_type, is_excluded)
       VALUES (?, 'live', '2026-11-10', '2026-11-10', ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'visa', 1, ?, 'expense', ?, 0)`,
    )
    .run(
      ws,
      amount,
      amount,
      description,
      `${description}-${amount}`,
      amount > 0 ? "refund" : "expense",
    ).lastInsertRowid as number;
}

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-comp-services-"));
  db = (await import("@/server/db/index")).getDb();
  const client = requireV3Database();
  destinations = await import("@/server/finance/destinations");
  tokens = await import("@/server/auth/api-tokens");
  webhooks = await import("@/server/webhooks/service");
  watchOnly = await import("@/server/crypto/watch-only");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  testDb = await createTestDatabase("penny_competitive_services");
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Competitive services', 'competitive-services')",
    [ws],
  );
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  db.prepare(
    "INSERT OR IGNORE INTO sync_runs (id, workspace_id, provider, started_at, completed_at, status, scrape_from_date) VALUES (1, ?, 'visa', '1970-01-01', '1970-01-01', 'completed', '1970-01-01')",
  ).run(ws);
});

afterAll(async () => {
  await closeV3Databases();
  for (const [name, value] of [
    ["PENNY_DATABASE_URL", envBackup.url],
    ["PENNY_DATABASE_APP_URL", envBackup.appUrl],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await testDb?.close();
  await stopSharedPostgres();
});

describe("external destinations", () => {
  it("marks a payment to a tracked child wallet as transfer_external and moves the asset, with undo", async () => {
    const assetId = db
      .prepare(
        "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES (?, 'Child wallet', 'cash', 'ILS', 1000)",
      )
      .run(ws).lastInsertRowid as number;
    const destId = await destinations.createTransferDestination(client, ws, {
      name: "Child",
      kind: "person",
      tracked: true,
      assetId,
    });
    const txnId = addTxn("Pocket money", -300);
    const preview = await destinations.previewTransactionDestination(client, ws, txnId, destId);
    expect(preview.after).toMatchObject({ flowType: "transfer_external", kind: "transfer" });
    const { undoToken } = await destinations.markTransactionDestination(client, ws, txnId, destId);
    const row = db
      .prepare(
        "SELECT flow_type AS flowType, kind, destination_id AS destinationId FROM transactions WHERE id = ?",
      )
      .get(txnId) as { flowType: string; kind: string; destinationId: number };
    expect(row).toMatchObject({
      flowType: "transfer_external",
      kind: "transfer",
      destinationId: destId,
    });
    expect(
      (
        db.prepare("SELECT manual_value AS v FROM assets WHERE id = ?").get(assetId) as {
          v: number;
        }
      ).v,
    ).toBe(1300);
    // Excluded from spending report view.
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM v_spend_rows WHERE transaction_id = ?").get(txnId),
    ).toEqual({ n: 0 });
    await destinations.undoTransactionDestination(client, ws, undoToken);
    expect(
      db
        .prepare(
          "SELECT flow_type AS flowType, destination_id AS destinationId FROM transactions WHERE id = ?",
        )
        .get(txnId),
    ).toEqual({
      flowType: "expense",
      destinationId: null,
    });
    expect(
      (
        db.prepare("SELECT manual_value AS v FROM assets WHERE id = ?").get(assetId) as {
          v: number;
        }
      ).v,
    ).toBe(1000);
  });

  it("keeps an untracked recipient as a single tagged expense", async () => {
    const destId = await destinations.createTransferDestination(client, ws, {
      name: "Contractor",
      tracked: false,
    });
    const txnId = addTxn("Contractor work", -200);
    await destinations.markTransactionDestination(client, ws, txnId, destId);
    const row = db
      .prepare(
        "SELECT flow_type AS flowType, kind, destination_id AS destinationId FROM transactions WHERE id = ?",
      )
      .get(txnId) as { flowType: string; kind: string; destinationId: number };
    expect(row).toMatchObject({ flowType: "expense", kind: "expense", destinationId: destId });
    expect(
      db.prepare("SELECT tag FROM transaction_tags WHERE transaction_id = ?").all(txnId),
    ).toContainEqual({ tag: "dest:Contractor" });
  });
});

describe("api tokens and webhooks service", () => {
  it("stores only the hash, enforces scopes/loopback and revokes", async () => {
    const created = await tokens.createApiToken(ws, {
      name: "Report bot",
      scopes: ["read:reports"],
    });
    expect((await tokens.listApiTokens(ws))[0]).toMatchObject({
      prefix: created.prefix,
      name: "Report bot",
    });
    const stored = await testDb.owner.get<{ token_hash: string }>(
      "SELECT token_hash FROM api_tokens WHERE id = $1",
      [String(created.id)],
    );
    expect(stored?.token_hash).not.toContain(created.token);
    expect(
      await tokens.verifyApiToken(created.token, "read:reports", { remoteAddress: "127.0.0.1" }),
    ).toMatchObject({ workspaceId: ws });
    expect(await tokens.verifyApiToken(created.token, "read:transactions")).toBeNull();
    expect(
      await tokens.verifyApiToken(created.token, "read:reports", { remoteAddress: "203.0.113.5" }),
    ).toBeNull();
    expect(await tokens.revokeApiToken(ws, created.id)).toBe(true);
    expect(await tokens.verifyApiToken(created.token, "read:reports")).toBeNull();
  });

  it("queues, signs and retries webhook deliveries", async () => {
    await expect(
      webhooks.registerWebhookEndpoint(ws, {
        url: "https://127.0.0.1/x",
        events: ["sync.completed"],
      }),
    ).rejects.toThrow();
    const endpoint = await webhooks.registerWebhookEndpoint(ws, {
      url: "https://hooks.example.com/penny",
      events: ["sync.completed"],
    });
    const ids = await webhooks.enqueueWebhookEvent(ws, "sync.completed", { run: 1 });
    expect(ids).toHaveLength(1);
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const okFetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const result = await webhooks.deliverDueWebhooks(ws, okFetch, new Date(Date.now() + 1000));
    expect(result).toEqual({ attempted: 1, delivered: 1, failed: 0 });
    expect(calls[0].url).toBe("https://hooks.example.com/penny");
    expect(calls[0].headers["X-Penny-Event"]).toBe("sync.completed");
    expect(calls[0].headers["X-Penny-Signature"]).toContain("v1=");
    expect((await webhooks.listWebhookDeliveries(ws))[0].status).toBe("delivered");
    expect(await webhooks.deleteWebhookEndpoint(ws, endpoint.id)).toBe(true);
  });
});

describe("watch-only wallets", () => {
  it("stores a public address, reads a balance and keeps a missing price null", async () => {
    const wallet = await watchOnly.addWatchOnlyWallet(ws, {
      label: "Cold BTC",
      network: "bitcoin",
      address: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
    });
    const fetcher = (async () =>
      new Response(
        JSON.stringify({ chain_stats: { funded_txo_sum: 200_000_000, spent_txo_sum: 50_000_000 } }),
        {
          status: 200,
        },
      )) as unknown as typeof fetch;
    const synced = await watchOnly.syncWatchOnlyWallet(ws, wallet.id, { fetcher });
    expect(synced).toMatchObject({
      network: "bitcoin",
      balance: 1.5,
      priceUsd: null,
      valueUsd: null,
    });
    expect(
      (await import("@/lib/crypto-address")).validateWatchAddress("bitcoin", "xprv123").ok,
    ).toBe(false);
    expect((await watchOnly.listWatchOnlyWallets(ws)).map((row) => row.id)).toContain(wallet.id);
    expect(await watchOnly.deleteWatchOnlyWallet(ws, wallet.id)).toBe(true);
    expect(await watchOnly.deleteWatchOnlyWallet(ws, wallet.id)).toBe(false);
  });
});
