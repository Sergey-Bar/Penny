import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inWorkspace } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
const ws = 1;
let reconcileFlows: typeof import("@/server/finance/pairing").reconcileFlows;
let facts: typeof import("@/server/finance/facts");

const txn = (accountNumber: string, description: string, chargedAmount: number, date: string) => ({
  accountNumber,
  description,
  chargedAmount,
  date,
});

async function listMatches() {
  const rows = await pg.owner.all<{
    id: number;
    kind: string;
    transactionId: number;
    description: string;
    otherDescription: string | null;
  }>(
    `SELECT m.id::int AS id, m.kind, t.id::int AS "transactionId", t.description,
            o.description AS "otherDescription"
       FROM flow_matches m
       JOIN transactions t ON t.id = m.primary_txn_id
       LEFT JOIN transactions o ON o.id = m.other_txn_id
      WHERE m.workspace_id = $1 AND m.status = 'active'
      ORDER BY t.date DESC, m.id DESC`,
    [ws],
  );
  return rows.map((r) => ({ ...r, id: Number(r.id), transactionId: Number(r.transactionId) }));
}

async function cancelMatch(matchId: number, workspaceId = ws): Promise<boolean> {
  const { parseFlowSnapshots } = await import("@/lib/flow-matches");
  return inWorkspace(pg.owner, workspaceId, async (tx) => {
    const match = await tx.get<{ id: number; before_json: string }>(
      `SELECT id::int AS id, before_json::text AS before_json FROM flow_matches
        WHERE id = $1 AND workspace_id = $2 AND status = 'active'`,
      [matchId, workspaceId],
    );
    if (!match) return false;
    const snapshots = parseFlowSnapshots(match.before_json);
    if (!snapshots.length) return false;
    for (const s of snapshots)
      await tx.query(
        `UPDATE transactions
            SET kind = $1, flow_type = $2, linked_txn_id = $3, transfer_pair_id = $4,
                category_id = $5, pairing_locked = true, updated_at = now()
          WHERE id = $6 AND workspace_id = $7`,
        [
          s.kind,
          s.flow_type,
          s.linked_txn_id,
          s.transfer_pair_id,
          s.category_id,
          s.id,
          workspaceId,
        ],
      );
    await tx.query(
      "UPDATE flow_matches SET status = 'cancelled', cancelled_at = now() WHERE id = $1 AND workspace_id = $2",
      [matchId, workspaceId],
    );
    return true;
  });
}

const row = async (description: string) => {
  const r = await pg.owner.get<{
    id: number;
    kind: string;
    flow_type: string;
    linked_txn_id: number | null;
    transfer_pair_id: number | null;
    pairing_locked: boolean;
  }>(
    `SELECT id::int AS id, kind, flow_type, linked_txn_id::int AS linked_txn_id,
            transfer_pair_id::int AS transfer_pair_id, pairing_locked
       FROM transactions WHERE workspace_id = $1 AND description = $2`,
    [ws, description],
  );
  return { ...r!, pairing_locked: r!.pairing_locked ? 1 : 0 };
};

beforeAll(async () => {
  pg = await createTestDatabase("penny_flow_matches");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  ({ reconcileFlows } = await import("@/server/finance/pairing"));
  facts = await import("@/server/finance/facts");
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Matches', 'matches')");
  const cred = async (provider: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
         VALUES (1, $1, $1, '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
      [provider],
    ))!.id;
  let seq = 0;
  const insert = async (provider: string, credentialId: number, rows: ReturnType<typeof txn>[]) => {
    const run = (await pg.owner.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, $1, $2, '2026-11-01', 'completed', '2026-11-01') RETURNING id::int AS id`,
      [provider, credentialId],
    ))!.id;
    for (const r of rows)
      await pg.owner.query(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            credential_id, dedup_hash, kind)
         VALUES (1, $1, $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed',
           $5, $6, $7, $8, $9)`,
        [
          r.accountNumber,
          r.date,
          r.chargedAmount,
          r.description,
          provider,
          run,
          credentialId,
          `match-${++seq}`,
          r.chargedAmount > 0 ? "income" : "expense",
        ],
      );
  };
  const hapoalim = await cred("hapoalim");
  const leumi = await cred("leumi");
  await insert("hapoalim", hapoalim, [txn("B1", "העברה ללאומי", -1000, "2026-11-05")]);
  await insert("leumi", leumi, [txn("L1", "העברה מהפועלים", 1000, "2026-11-06")]);
  await reconcileFlows(pg.owner, ws);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("parseFlowSnapshots", () => {
  it("keeps valid rows and drops anything malformed", async () => {
    const { parseFlowSnapshots } = await import("@/lib/flow-matches");
    const valid = {
      id: 4,
      kind: "expense",
      flow_type: "expense",
      linked_txn_id: null,
      transfer_pair_id: null,
      category_id: 2,
    };
    expect(parseFlowSnapshots(JSON.stringify([valid]))).toEqual([valid]);
    expect(parseFlowSnapshots("not json")).toEqual([]);
    expect(parseFlowSnapshots(JSON.stringify({ id: 1 }))).toEqual([]);
    expect(parseFlowSnapshots(JSON.stringify([{ ...valid, flow_type: "mystery" }]))).toEqual([]);
    expect(parseFlowSnapshots(JSON.stringify([{ ...valid, id: "4" }]))).toEqual([]);
    expect(parseFlowSnapshots(JSON.stringify([{ ...valid, category_id: 2.5 }]))).toEqual([]);
    expect(parseFlowSnapshots(JSON.stringify([valid, null, 7]))).toHaveLength(1);
  });
});

describe("automatic matches", () => {
  it("shows the transfer the engine paired", async () => {
    const matches = await listMatches();
    expect(matches).toHaveLength(1);
    expect(matches[0].kind).toBe("transfer");
    expect(matches[0].otherDescription).toBe("העברה מהפועלים");
    expect(await facts.spendBetween(pg.owner, ws, "2026-11-01", "2026-11-30")).toBe(0);
  });

  it("undoes the match, locks both rows and lets the expense show again", async () => {
    const [match] = await listMatches();
    expect(await cancelMatch(match.id)).toBe(true);

    const out = await row("העברה ללאומי");
    const incoming = await row("העברה מהפועלים");
    expect(out.flow_type).toBe("expense");
    expect(out.kind).toBe("expense");
    expect(out.transfer_pair_id).toBeNull();
    expect(incoming.flow_type).toBe("income");
    expect(incoming.transfer_pair_id).toBeNull();
    expect(out.pairing_locked).toBe(1);
    expect(incoming.pairing_locked).toBe(1);

    // The expense the transfer had hidden is back, and the engine will not hide it again.
    expect(await facts.spendBetween(pg.owner, ws, "2026-11-01", "2026-11-30")).toBe(1000);
    expect(await facts.incomeBetween(pg.owner, ws, "2026-11-01", "2026-11-30")).toBe(1000);
    expect((await reconcileFlows(pg.owner, ws)).transfersPaired).toBe(0);
    expect(await listMatches()).toHaveLength(0);
  });

  it("cannot cancel the same match twice or one from another workspace", async () => {
    const { id } = (await pg.owner.get<{ id: number }>(
      "SELECT id::int AS id FROM flow_matches LIMIT 1",
    ))!;
    expect(await cancelMatch(id)).toBe(false);
    expect(await cancelMatch(id, ws + 1)).toBe(false);
    expect(await cancelMatch(999_999)).toBe(false);
  });
});
