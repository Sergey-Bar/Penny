import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import type { SqlClient } from "@penny/db";

let client: SqlClient;
let testDb: TestDatabase;
let destinations: typeof import("@/server/finance/destinations");
const ws = 1;
let syncRunId: number;
let counter = 0;

async function addSyncRun(): Promise<number> {
  const row = await client.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'file', now(), 'completed', '1970-01-01') RETURNING id::int AS id`,
    [ws],
  );
  return Number(row!.id);
}

async function addTxn(
  overrides: {
    amount?: number;
    kind?: "expense" | "income" | "transfer";
    flowType?: string;
    destinationId?: number | null;
    tags?: string[];
  } = {},
): Promise<number> {
  counter += 1;
  const amount = overrides.amount ?? -100;
  const row = await client.get<{ id: number }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type, destination_id, is_excluded)
     VALUES ($1, '1234', '2026-11-10', '2026-11-10', $2, 'ILS', $2, 'ILS', $3, 'normal', 'completed',
             'file', $4, $5, $6, $7, $8, false)
     RETURNING id::int AS id`,
    [
      ws,
      amount,
      `Destination txn ${counter}`,
      syncRunId,
      `dest-hash-${counter}`,
      overrides.kind ?? "expense",
      overrides.flowType ?? (overrides.kind === "transfer" ? "transfer_internal" : "expense"),
      overrides.destinationId ?? null,
    ],
  );
  const id = Number(row!.id);
  for (const tag of overrides.tags ?? []) {
    await client.query(
      "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
      [ws, id, tag],
    );
  }
  return id;
}

async function addAsset(value: number | null, symbol: string | null = null): Promise<number> {
  counter += 1;
  const row = await client.get<{ id: number }>(
    `INSERT INTO assets (workspace_id, name, type, currency, symbol, manual_value)
     VALUES ($1, $2, 'cash', 'ILS', $3, $4) RETURNING id::int AS id`,
    [ws, `Asset ${counter}`, symbol, value],
  );
  return Number(row!.id);
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_destinations_cov");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  client = testDb.owner;
  await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  destinations = await import("@/server/finance/destinations");
  syncRunId = await addSyncRun();
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("transfer destinations coverage", () => {
  it("validates names, kinds and tracked assets on create", async () => {
    await expect(destinations.createTransferDestination(client, ws, { name: "  " })).rejects.toThrow(
      /name/,
    );
    await expect(
      destinations.createTransferDestination(client, ws, { name: "x".repeat(81) }),
    ).rejects.toThrow(/name/);

    const fallbackKind = await destinations.createTransferDestination(client, ws, {
      name: "Blank kind",
      kind: "   ",
      tracked: true,
    });
    const created = (await destinations.listTransferDestinations(client, ws)).find(
      (d) => d.id === fallbackKind,
    );
    expect(created).toMatchObject({ kind: "person", tracked: true, assetId: null });

    const trimmed = await destinations.createTransferDestination(client, ws, {
      name: "Long kind",
      kind: ` ${"k".repeat(40)} `,
      tracked: false,
      assetId: 123456,
    });
    expect(
      (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === trimmed),
    ).toMatchObject({
      kind: "k".repeat(30),
      tracked: false,
      assetId: null,
    });

    await expect(
      destinations.createTransferDestination(client, ws, {
        name: "Missing asset",
        tracked: true,
        assetId: 999999,
      }),
    ).rejects.toThrow(/Unknown asset/);

    const assetId = await addAsset(100);
    const tracked = await destinations.createTransferDestination(client, ws, {
      name: "Tracked",
      tracked: true,
      assetId,
    });
    expect(
      (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === tracked),
    ).toMatchObject({
      tracked: true,
      assetId,
    });
  });

  it("updates every field, handles missing rows and rejects blank names", async () => {
    const assetId = await addAsset(250);
    const id = await destinations.createTransferDestination(client, ws, {
      name: "Update me",
      kind: "person",
    });

    expect(await destinations.updateTransferDestination(client, ws, 999999, { name: "Nope" })).toBe(
      false,
    );
    await expect(
      destinations.updateTransferDestination(client, ws, id, { name: "" }),
    ).rejects.toThrow(/name/);
    await expect(
      destinations.updateTransferDestination(client, ws, id, { name: "y".repeat(81) }),
    ).rejects.toThrow(/name/);
    await expect(
      destinations.updateTransferDestination(client, ws, id, { tracked: true, assetId: 999999 }),
    ).rejects.toThrow(/Unknown asset/);

    expect(await destinations.updateTransferDestination(client, ws, id, { name: "Renamed" })).toBe(
      true,
    );
    let row = (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === id);
    expect(row).toMatchObject({ name: "Renamed", kind: "person", tracked: false, assetId: null });

    expect(
      await destinations.updateTransferDestination(client, ws, id, { tracked: true, assetId }),
    ).toBe(true);
    row = (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === id);
    expect(row).toMatchObject({ tracked: true, assetId });

    expect(await destinations.updateTransferDestination(client, ws, id, { kind: "company" })).toBe(
      true,
    );
    row = (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === id);
    expect(row).toMatchObject({ kind: "company", tracked: true, assetId });

    expect(
      await destinations.updateTransferDestination(client, ws, id, {
        tracked: false,
        archived: true,
      }),
    ).toBe(true);
    row = (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === id);
    expect(row).toMatchObject({ tracked: false, assetId: null, archived: true });

    expect(await destinations.updateTransferDestination(client, ws, id, { archived: false })).toBe(
      true,
    );
    row = (await destinations.listTransferDestinations(client, ws)).find((d) => d.id === id);
    expect(row).toMatchObject({ archived: false, tracked: false, assetId: null });
  });

  it("archives a used destination and deletes an unused one", async () => {
    const usedId = await destinations.createTransferDestination(client, ws, {
      name: "Used destination",
      tracked: false,
    });
    const txnId = await addTxn({
      destinationId: usedId,
      tags: ["dest:Used destination"],
    });
    expect(await destinations.deleteTransferDestination(client, ws, 999999)).toBe(false);
    expect(await destinations.deleteTransferDestination(client, ws, usedId)).toBe(true);
    const archived = (await destinations.listTransferDestinations(client, ws)).find(
      (d) => d.id === usedId,
    );
    expect(archived?.archived).toBe(true);

    const unusedId = await destinations.createTransferDestination(client, ws, {
      name: "Unused destination",
      tracked: false,
    });
    expect(await destinations.deleteTransferDestination(client, ws, unusedId)).toBe(true);
    expect(
      (await destinations.listTransferDestinations(client, ws)).some((d) => d.id === unusedId),
    ).toBe(false);
    expect(txnId).toBeGreaterThan(0);
  });

  it("previews null, untracked and tracked destinations", async () => {
    const untrackedId = await destinations.createTransferDestination(client, ws, {
      name: "Contractor",
      tracked: false,
    });
    const assetId = await addAsset(1000);
    const trackedId = await destinations.createTransferDestination(client, ws, {
      name: "Child wallet",
      tracked: true,
      assetId,
    });

    const regular = await addTxn({ tags: ["dest:Old", "keep"] });
    const previewNull = await destinations.previewTransactionDestination(client, ws, regular, null);
    expect(previewNull.after).toMatchObject({
      flowType: "expense",
      kind: "expense",
      destinationId: null,
      countedInSpending: true,
      removedFromBudget: false,
    });

    const transfer = await addTxn({ kind: "transfer", tags: ["dest:Old"] });
    const previewTransfer = await destinations.previewTransactionDestination(
      client,
      ws,
      transfer,
      untrackedId,
    );
    expect(previewTransfer.after).toMatchObject({
      flowType: "transfer_internal",
      kind: "expense",
    });
    expect(previewTransfer.after.tags).toContain("dest:Contractor");

    const external = await addTxn({
      flowType: "transfer_external",
      kind: "transfer",
    });
    const previewExternal = await destinations.previewTransactionDestination(
      client,
      ws,
      external,
      untrackedId,
    );
    expect(previewExternal.after).toMatchObject({ flowType: "expense", kind: "expense" });

    const trackedPreview = await destinations.previewTransactionDestination(
      client,
      ws,
      regular,
      trackedId,
    );
    expect(trackedPreview.after).toMatchObject({
      flowType: "transfer_external",
      kind: "transfer",
      countedInSpending: false,
      removedFromBudget: true,
    });
    expect(trackedPreview.after.tags).toEqual(["dest:Old", "keep"]);

    await expect(
      destinations.previewTransactionDestination(client, ws, regular, 999999),
    ).rejects.toThrow(/Unknown destination/);
    await expect(
      destinations.previewTransactionDestination(client, ws, 999999, null),
    ).rejects.toThrow(/Unknown transaction/);
  });

  it("marks tracked, untracked and cleared destinations with undo", async () => {
    const assetId = await addAsset(1000);
    const nullAssetId = await addAsset(null, "ABC");
    const assetIdForMissing = await addAsset(500);
    const trackedId = await destinations.createTransferDestination(client, ws, {
      name: "Tracked mark",
      tracked: true,
      assetId,
    });
    const zeroAssetDestId = await destinations.createTransferDestination(client, ws, {
      name: "Zero value mark",
      tracked: true,
      assetId: nullAssetId,
    });
    const missingAssetDestId = await destinations.createTransferDestination(client, ws, {
      name: "Deleted asset mark",
      tracked: true,
      assetId: assetIdForMissing,
    });
    const untrackedId = await destinations.createTransferDestination(client, ws, {
      name: "Untracked mark",
      tracked: false,
    });

    const txnId = await addTxn({ amount: -300, tags: ["dest:Old"] });
    const marked = await destinations.markTransactionDestination(client, ws, txnId, trackedId);
    expect(marked.preview.after).toMatchObject({
      flowType: "transfer_external",
      kind: "transfer",
      destinationId: trackedId,
    });
    const asset = await client.get<{ value: number }>(
      "SELECT manual_value::float8 AS value FROM assets WHERE id = $1",
      [assetId],
    );
    expect(Number(asset?.value)).toBe(1300);

    const preUndo = await client.get<{ json: string | Record<string, unknown> }>(
      "SELECT before_json AS json FROM reconcile_undo WHERE token = $1",
      [marked.undoToken],
    );
    const preUndoJson =
      typeof preUndo?.json === "string" ? JSON.parse(preUndo.json) : preUndo?.json;
    expect(preUndoJson?.assetEffect).toEqual({
      assetId,
      before: 1000,
      after: 1300,
    });

    await destinations.undoTransactionDestination(client, ws, marked.undoToken);
    expect(
      Number(
        (
          await client.get<{ value: number }>(
            "SELECT manual_value::float8 AS value FROM assets WHERE id = $1",
            [assetId],
          )
        )?.value,
      ),
    ).toBe(1000);

    const clearToken = (await destinations.markTransactionDestination(client, ws, txnId, null))
      .undoToken;
    expect(
      (
        await client.get<{ destinationId: number | null; kind: string }>(
          "SELECT destination_id::int AS \"destinationId\", kind FROM transactions WHERE id = $1",
          [txnId],
        )
      )?.destinationId,
    ).toBeNull();
    await destinations.undoTransactionDestination(client, ws, clearToken);

    const untrackedMark = await destinations.markTransactionDestination(
      client,
      ws,
      txnId,
      untrackedId,
    );
    expect(
      await client.all("SELECT tag FROM transaction_tags WHERE transaction_id = $1", [txnId]),
    ).toContainEqual({ tag: "dest:Untracked mark" });
    await destinations.undoTransactionDestination(client, ws, untrackedMark.undoToken);

    const zeroMark = await destinations.markTransactionDestination(
      client,
      ws,
      txnId,
      zeroAssetDestId,
    );
    expect(zeroMark.undoToken).toBeTruthy();
    await destinations.undoTransactionDestination(client, ws, zeroMark.undoToken);

    await client.query("DELETE FROM assets WHERE id = $1", [assetIdForMissing]);
    const missingAssetMark = await destinations.markTransactionDestination(
      client,
      ws,
      txnId,
      missingAssetDestId,
    );
    const missingJson = await client.get<{ json: string | Record<string, unknown> }>(
      "SELECT before_json AS json FROM reconcile_undo WHERE token = $1",
      [missingAssetMark.undoToken],
    );
    const missingParsed =
      typeof missingJson?.json === "string" ? JSON.parse(missingJson.json) : missingJson?.json;
    expect(missingParsed?.assetEffect).toBeNull();
    await destinations.undoTransactionDestination(client, ws, missingAssetMark.undoToken);
  });

  it("rejects expired or malformed undo tokens", async () => {
    await expect(
      destinations.undoTransactionDestination(client, ws, "missing-token"),
    ).rejects.toThrow(/Undo expired/);

    await client.query(
      "INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES ($1, $2, $3::jsonb)",
      ["wrong-kind", ws, JSON.stringify({ kind: "other", rows: [] })],
    );
    await expect(
      destinations.undoTransactionDestination(client, ws, "wrong-kind"),
    ).rejects.toThrow(/Unknown undo token/);

    await client.query(
      "INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES ($1, $2, $3::jsonb)",
      ["empty-rows", ws, JSON.stringify({ kind: "destination", rows: [] })],
    );
    await expect(
      destinations.undoTransactionDestination(client, ws, "empty-rows"),
    ).rejects.toThrow(/Unknown undo token/);
  });
});
