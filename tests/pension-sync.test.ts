import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const scrape = vi.hoisted(() => vi.fn());
vi.mock("israeli-pension-scrapers", () => ({ scrapePension: scrape }));

import { SYNC_ERRORS } from "@/lib/sync-errors";
import { closeV3Databases } from "@/server/v3/db";
import {
  deletePensionConnection,
  listPensionConnections,
  replacePensionAssets,
  savePensionConnection,
  startPensionSync,
} from "@/server/pension/sync";
import type { ScrapedAccount } from "@/server/pension/parsers";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

const account = (accountNumber: string, balance: number, extra: Partial<ScrapedAccount> = {}) => ({
  accountNumber,
  label: `מוצר ${accountNumber}`,
  balance,
  currency: "ILS",
  transactions: [],
  ...extra,
});

let testDb: TestDatabase;

describe("replacePensionAssets", () => {
  beforeAll(async () => {
    testDb = await createTestDatabase("penny_pension_sync");
    await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    await closeV3Databases();
    await testDb?.close();
    await stopSharedPostgres();
  });

  beforeEach(async () => {
    scrape.mockReset();
    await testDb.owner.query(`
      DELETE FROM asset_snapshots;
      DELETE FROM assets;
      DELETE FROM pension_sync_logs;
      DELETE FROM pension_connections;
      DELETE FROM transactions;
      DELETE FROM sync_runs;
      DELETE FROM workspace_settings WHERE key = 'logs_cleared_at';
    `);
    await testDb.owner.query(
      `INSERT INTO pension_connections (id, workspace_id, fund_id, credentials_encrypted, iv, auth_tag, last_error)
       VALUES (7, 1, 'excellence', decode('00', 'hex'), decode('00', 'hex'), decode('00', 'hex'), 'old error')`,
    );
  });

  const assets = async () =>
    await testDb.owner.all<{
      note: string | null;
      value: number | null;
      currency: string;
      symbol: string | null;
      cost: number | null;
    }>(
      `SELECT note, manual_value::float8 AS value, currency, symbol, cost_basis::float8 AS cost
           FROM assets ORDER BY note NULLS FIRST`,
    );

  it("keeps a completed or interrupted status across a restart", async () => {
    await testDb.owner.query(
      `INSERT INTO pension_connections (id, workspace_id, fund_id, credentials_encrypted, iv, auth_tag)
       VALUES (99, 1, 'excellence', decode('00', 'hex'), decode('00', 'hex'), decode('00', 'hex'))`,
    );
    await testDb.owner.query(
      `INSERT INTO pension_sync_logs (workspace_id, connection_id, fund_id, status, accounts_count, completed_at)
       VALUES (1, 99, 'excellence', 'done', 3, now())`,
    );
    const done = (await listPensionConnections(1)).find((c) => c.id === 99);
    expect(done?.state).toBe("done");
    expect(done?.message).toBe("3");

    await testDb.owner.query(
      `INSERT INTO pension_connections (id, workspace_id, fund_id, credentials_encrypted, iv, auth_tag)
       VALUES (98, 1, 'excellence', decode('00', 'hex'), decode('00', 'hex'), decode('00', 'hex'))`,
    );
    await testDb.owner.query(
      `INSERT INTO pension_sync_logs (workspace_id, connection_id, fund_id, status, message)
       VALUES (1, 98, 'excellence', 'running', 'Working')`,
    );
    const interrupted = (await listPensionConnections(1)).find((c) => c.id === 98);
    expect(interrupted?.state).toBe("error");
    expect(interrupted?.message).toContain("interrupted");
  });

  it("upserts the scraped products and drops the ones the provider no longer shows", async () => {
    await replacePensionAssets(1, 7, [account("a", 100), account("b", 200)]);
    await replacePensionAssets(1, 7, [account("a", 150, { currency: "USD", costBasis: 90 })]);
    expect(await assets()).toEqual([
      { note: "pension:excellence:a", value: 150, currency: "USD", symbol: null, cost: 90 },
    ]);
    const conn = await testDb.owner.get<{
      last_error: string | null;
      last_sync_at: Date | null;
    }>("SELECT last_error, last_sync_at FROM pension_connections WHERE id = 7");
    expect(conn?.last_error).toBeNull();
    expect(conn?.last_sync_at).not.toBeNull();
  });

  it("zeroes a dropped product that has value history instead of deleting the history", async () => {
    await replacePensionAssets(1, 7, [account("a", 100), account("b", 200)]);
    const b = await testDb.owner.get<{ id: string }>(
      `SELECT id::text AS id FROM assets WHERE note = 'pension:excellence:b'`,
    );
    if (!b) throw new Error("missing asset");
    await testDb.owner.query(
      `INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES ($1, '2026-01-01', 200)`,
      [b.id],
    );
    await replacePensionAssets(1, 7, [account("a", 100)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([
      ["pension:excellence:a", 100],
      ["pension:excellence:b", 0],
    ]);
    const snapshots = await testDb.owner.get<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM asset_snapshots",
    );
    expect(snapshots).toEqual({ n: 1 });
  });

  it("leaves other connections' and hand-made assets alone", async () => {
    await testDb.owner.query(
      `INSERT INTO assets (workspace_id, name, type, manual_value, note) VALUES
       (1, 'other', 'pension', 5, 'pension:70:x'), (1, 'mine', 'cash', 6, NULL)`,
    );
    await replacePensionAssets(1, 7, [account("a", 1)]);
    expect((await assets()).map((a) => a.note)).toEqual([
      null,
      "pension:70:x",
      "pension:excellence:a",
    ]);
  });

  it("updates existing assets without duplicating when a fund is disconnected and reconnected", async () => {
    await replacePensionAssets(1, 7, [account("a", 100)]);
    await deletePensionConnection(1, 7);
    const { id: newId } = await savePensionConnection(1, "excellence", {
      username: "u",
      password: "p",
    });
    expect(newId).not.toBe(7);
    await replacePensionAssets(1, newId, [account("a", 250)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([["pension:excellence:a", 250]]);
  });

  it("re-keys fund-scoped assets when a second connection for the same fund is added", async () => {
    await replacePensionAssets(1, 7, [account("a", 100), account("b", 50)]);
    await testDb.owner.query(
      `INSERT INTO pension_connections (id, workspace_id, fund_id, credentials_encrypted, iv, auth_tag)
       VALUES (8, 1, 'excellence', decode('00', 'hex'), decode('00', 'hex'), decode('00', 'hex'))`,
    );
    await replacePensionAssets(1, 7, [account("a", 100), account("b", 50)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([
      ["pension:excellence:7:a", 100],
      ["pension:excellence:7:b", 50],
    ]);
  });

  it("migrates legacy connection-id asset keys in-place without duplicating", async () => {
    await testDb.owner.query(
      `INSERT INTO assets (workspace_id, name, type, manual_value, note) VALUES
       (1, 'legacy', 'pension', 80, 'pension:7:a')`,
    );
    await replacePensionAssets(1, 7, [account("a", 120)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([["pension:excellence:a", 120]]);
  });

  it("collapses two legacy key shapes into the canonical asset", async () => {
    await testDb.owner.query(
      `INSERT INTO assets (workspace_id, name, type, manual_value, note) VALUES
       (1, 'legacy connection', 'pension', 80, 'pension:7:a'),
       (1, 'legacy fund', 'pension', 90, 'pension:excellence:a')`,
    );
    await replacePensionAssets(1, 7, [account("a", 120)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([["pension:excellence:a", 120]]);
  });

  it("never zeroes or deletes a sibling connection's assets", async () => {
    await testDb.owner.query(
      `INSERT INTO pension_connections (id, workspace_id, fund_id, credentials_encrypted, iv, auth_tag)
       VALUES (8, 1, 'excellence', decode('00', 'hex'), decode('00', 'hex'), decode('00', 'hex'))`,
    );
    await replacePensionAssets(1, 8, [account("a", 200)]);
    await replacePensionAssets(1, 7, [account("a", 120)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([
      ["pension:excellence:7:a", 120],
      ["pension:excellence:8:a", 200],
    ]);

    // A product removed from connection 7 must still be stale for connection 7, while 8 keeps its own.
    await replacePensionAssets(1, 7, [account("b", 50)]);
    expect((await assets()).map((a) => [a.note, a.value])).toEqual([
      ["pension:excellence:7:b", 50],
      ["pension:excellence:8:a", 200],
    ]);
  });

  it("keeps a listed product that came without a balance", async () => {
    await replacePensionAssets(1, 7, [account("a", 100)]);
    await replacePensionAssets(1, 7, [{ ...account("a", 0), balance: undefined }]);
    expect((await assets()).map((a) => a.value)).toEqual([100]);
  });

  it("keeps the last good assets and records a redacted error when a scrape fails", async () => {
    const { id } = await savePensionConnection(1, "meitav", {
      id: "012345678",
      phone: "0501234567",
    });
    await replacePensionAssets(1, id, [account("a", 100)]);
    const sync = async (outcome: object) => {
      scrape.mockResolvedValueOnce(outcome);
      expect(await startPensionSync(1, id)).toBe(true);
      await vi.waitFor(async () =>
        expect((await listPensionConnections(1)).find((c) => c.id === id)?.state).toBe("error"),
      );
      const row = await testDb.owner.get<{ last_error: string }>(
        `SELECT last_error FROM pension_connections WHERE id = $1`,
        [id],
      );
      return row as { last_error: string };
    };

    const failed = await sync({
      success: false,
      accounts: [],
      errorMessage: "login failed for 012345678",
    });
    expect(failed.last_error).not.toContain("012345678");
    expect((await assets()).map((a) => a.value)).toEqual([100]);

    // "Success" with nothing in it is a failure too, not a reason to drop every product.
    const empty = await sync({ success: true, accounts: [] });
    expect(empty.last_error).toBe(SYNC_ERRORS.pensionNoData);
    expect((await assets()).map((a) => a.value)).toEqual([100]);
  });

  it("stores itemized holdings only, so the portfolio is not counted twice", async () => {
    await replacePensionAssets(1, 7, [
      account("1159250", 50000, { assetType: "stock" }),
      account("available-cash", 500, { assetType: "cash" }),
    ]);
    const total = await testDb.owner.get<{ s: number }>(
      `SELECT SUM(manual_value)::float8 AS s FROM assets`,
    );
    expect(total?.s).toBe(50500);
    expect((await assets()).some((a) => /portfolio|total/.test(a.note ?? ""))).toBe(false);
  });
});
