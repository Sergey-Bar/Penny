import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let db: ReturnType<typeof import("@/server/db/index").getDb>;
let destinations: typeof import("@/server/finance/destinations");
let tokens: typeof import("@/server/auth/api-tokens");
let webhooks: typeof import("@/server/webhooks/service");
let watchOnly: typeof import("@/server/crypto/watch-only");
let ws: number;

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
  destinations = await import("@/server/finance/destinations");
  tokens = await import("@/server/auth/api-tokens");
  webhooks = await import("@/server/webhooks/service");
  watchOnly = await import("@/server/crypto/watch-only");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  db.prepare(
    "INSERT OR IGNORE INTO sync_runs (id, workspace_id, provider, started_at, completed_at, status, scrape_from_date) VALUES (1, ?, 'visa', '1970-01-01', '1970-01-01', 'completed', '1970-01-01')",
  ).run(ws);
});

describe("external destinations", () => {
  it("marks a payment to a tracked child wallet as transfer_external and moves the asset, with undo", () => {
    const assetId = db
      .prepare(
        "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES (?, 'Child wallet', 'cash', 'ILS', 1000)",
      )
      .run(ws).lastInsertRowid as number;
    const destId = destinations.createTransferDestination(ws, {
      name: "Child",
      kind: "person",
      tracked: true,
      assetId,
    });
    const txnId = addTxn("Pocket money", -300);
    const preview = destinations.previewTransactionDestination(ws, txnId, destId);
    expect(preview.after).toMatchObject({ flowType: "transfer_external", kind: "transfer" });
    const { undoToken } = destinations.markTransactionDestination(ws, txnId, destId);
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
    destinations.undoTransactionDestination(ws, undoToken);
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

  it("counts a payment once, and moves it when the recipient changes", () => {
    const wallet = (name: string) => {
      const assetId = Number(
        db
          .prepare(
            "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES (?, ?, 'cash', 'ILS', 1000)",
          )
          .run(ws, name).lastInsertRowid,
      );
      const value = () =>
        (
          db.prepare("SELECT manual_value AS v FROM assets WHERE id = ?").get(assetId) as {
            v: number;
          }
        ).v;
      return {
        value,
        id: destinations.createTransferDestination(ws, { name, tracked: true, assetId }),
      };
    };
    const first = wallet("First wallet");
    const second = wallet("Second wallet");
    const txnId = addTxn("Allowance", -300);
    destinations.markTransactionDestination(ws, txnId, first.id);
    destinations.markTransactionDestination(ws, txnId, first.id);
    expect(first.value()).toBe(1300);
    const moved = destinations.markTransactionDestination(ws, txnId, second.id);
    expect([first.value(), second.value()]).toEqual([1000, 1300]);
    destinations.undoTransactionDestination(ws, moved.undoToken);
    expect([first.value(), second.value()]).toEqual([1300, 1000]);
    destinations.markTransactionDestination(ws, txnId, null);
    expect(first.value()).toBe(1000);
    expect(() => destinations.undoTransactionDestination(ws, "missing")).toThrow("expired");
    expect(() => destinations.markTransactionDestination(ws, 999_999, null)).toThrow("transaction");
    expect(() => destinations.markTransactionDestination(ws, txnId, 999_999)).toThrow(
      "destination",
    );
  });

  it("edits, archives a used recipient and deletes an unused one", () => {
    const id = destinations.createTransferDestination(ws, { name: "Gardener", kind: " " });
    const get = () => destinations.listTransferDestinations(ws).find((d) => d.id === id);
    expect(get()).toMatchObject({ kind: "person", tracked: false });
    expect(
      destinations.updateTransferDestination(ws, id, { name: "Garden", kind: "service" }),
    ).toBe(true);
    expect(() => destinations.updateTransferDestination(ws, id, { name: " " })).toThrow("required");
    expect(() =>
      destinations.updateTransferDestination(ws, id, { tracked: true, assetId: 999_999 }),
    ).toThrow("Unknown asset");
    expect(() => destinations.createTransferDestination(ws, { name: "" })).toThrow("required");
    expect(destinations.updateTransferDestination(ws, 999_999, {})).toBe(false);
    destinations.markTransactionDestination(ws, addTxn("Garden work", -90), id);
    expect(destinations.deleteTransferDestination(ws, id)).toBe(true);
    expect(get()).toMatchObject({ name: "Garden", archived: true });
    const unused = destinations.createTransferDestination(ws, { name: "Unused" });
    expect(destinations.deleteTransferDestination(ws, unused)).toBe(true);
    expect(destinations.deleteTransferDestination(ws, unused)).toBe(false);
  });

  it("keeps an untracked recipient as a single tagged expense", () => {
    const destId = destinations.createTransferDestination(ws, {
      name: "Contractor",
      tracked: false,
    });
    const txnId = addTxn("Contractor work", -200);
    destinations.markTransactionDestination(ws, txnId, destId);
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
  it("stores only the hash, enforces scopes/loopback and revokes", () => {
    const created = tokens.createApiToken(ws, { name: "Report bot", scopes: ["read:reports"] });
    expect(tokens.listApiTokens(ws)[0]).toMatchObject({
      prefix: created.prefix,
      name: "Report bot",
    });
    expect(db.prepare("SELECT token_hash FROM api_tokens WHERE id = ?").get(created.id)).toEqual({
      token_hash: expect.not.stringContaining(created.token),
    });
    expect(
      tokens.verifyApiToken(created.token, "read:reports", { remoteAddress: "127.0.0.1" }),
    ).toMatchObject({ workspaceId: ws });
    expect(tokens.verifyApiToken(created.token, "read:transactions")).toBeNull();
    expect(
      tokens.verifyApiToken(created.token, "read:reports", { remoteAddress: "203.0.113.5" }),
    ).toBeNull();
    expect(tokens.revokeApiToken(ws, created.id)).toBe(true);
    expect(tokens.verifyApiToken(created.token, "read:reports")).toBeNull();
  });

  it("retries a failed webhook a minute later, not the next day", async () => {
    const endpoint = webhooks.registerWebhookEndpoint(ws, {
      url: "https://retry.example.com/hook",
      events: ["sync.failed"],
    });
    webhooks.enqueueWebhookEvent(ws, "sync.failed", { run: 2 });
    const start = Date.now() + 1000;
    const down: typeof fetch = async () => new Response(null, { status: 500 });
    const up: typeof fetch = async () => new Response(null, { status: 204 });
    expect((await webhooks.deliverDueWebhooks(ws, down, new Date(start))).failed).toBe(1);
    expect((await webhooks.deliverDueWebhooks(ws, up, new Date(start + 30_000))).attempted).toBe(0);
    expect((await webhooks.deliverDueWebhooks(ws, up, new Date(start + 61_000))).delivered).toBe(1);
    webhooks.deleteWebhookEndpoint(ws, endpoint.id);
  });

  it("queues, signs and retries webhook deliveries", async () => {
    expect(() =>
      webhooks.registerWebhookEndpoint(ws, {
        url: "https://127.0.0.1/x",
        events: ["sync.completed"],
      }),
    ).toThrow();
    const endpoint = webhooks.registerWebhookEndpoint(ws, {
      url: "https://hooks.example.com/penny",
      events: ["sync.completed"],
    });
    const ids = webhooks.enqueueWebhookEvent(ws, "sync.completed", { run: 1 });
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
    expect(webhooks.listWebhookDeliveries(ws)[0].status).toBe("delivered");
    expect(webhooks.deleteWebhookEndpoint(ws, endpoint.id)).toBe(true);
  });
});

describe("watch-only wallets", () => {
  it("stores a public address, reads a balance and keeps a missing price null", async () => {
    const wallet = watchOnly.addWatchOnlyWallet(ws, {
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
  });
});
