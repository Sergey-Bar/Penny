import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { headerFingerprint } from "@/lib/file-import";
import { computeDedupHash } from "@/server/lib/dedup";
import type { SqlValue } from "@penny/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

describe("import profile fingerprint", () => {
  it("ignores invisible direction marks and BOM that Hebrew exports add", () => {
    expect(headerFingerprint(["\ufeffתאריך", "\u200fתיאור\u200f", "\u202bסכום\u202c"])).toBe(
      headerFingerprint(["תאריך", "תיאור", "סכום"]),
    );
  });
});

describe("import history and undo", () => {
  let pg: TestDatabase;
  const ws = 1;
  let createImportAccount: typeof import("@penny/db").createImportAccount;
  let createLegacySyncRun: typeof import("@/server/db/queries/imports").createLegacySyncRun;
  let insertFileImport: typeof import("@/server/db/queries/imports").insertFileImport;
  let listFileImports: typeof import("@/server/db/queries/imports").listFileImports;
  let deleteFileImport: typeof import("@/server/db/queries/imports").deleteFileImport;
  let reclassifyWorkspace: typeof import("@/server/lib/import/reclassify").reclassifyWorkspace;

  beforeAll(async () => {
    pg = await createTestDatabase("penny_import_hist");
    process.env.PENNY_DATABASE_URL = pg.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    await pg.owner.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Default', 'default') ON CONFLICT DO NOTHING",
    );
    await pg.owner.query(
      `INSERT INTO categories (workspace_id, name, color, kind) VALUES
         (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income')
       ON CONFLICT DO NOTHING`,
    );
    ({ createImportAccount } = await import("@penny/db"));
    ({ createLegacySyncRun, insertFileImport, listFileImports, deleteFileImport } =
      await import("@/server/db/queries/imports"));
    ({ reclassifyWorkspace } = await import("@/server/lib/import/reclassify"));
  });

  afterAll(async () => {
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await pg?.close();
    await stopSharedPostgres();
  });

  const rows = (sql: string, params: SqlValue[] = []) => pg.owner.query(sql, params);

  it("undoing the second import leaves the first one's rows, even the overlapping ones", async () => {
    const firstRows = [
      { date: "2026-03-01", description: "שופרסל", amount: -120, seq: 0 },
      { date: "2026-03-02", description: "פז", amount: -200, seq: 0 },
    ];
    const first = await insertFileImport(ws, "1234", firstRows, "bank", "march.csv");
    const second = await insertFileImport(
      ws,
      "1234",
      [...firstRows, { date: "2026-03-05", description: "חשמל", amount: -400, seq: 0 }],
      "bank",
      "march-again.csv",
    );
    expect(second.added).toBe(1); // the overlap is not counted twice
    const history = await listFileImports(ws);
    expect(history.map((h) => [h.fileName, h.rows])).toEqual([
      ["march-again.csv", 1],
      ["march.csv", 2],
    ]);
    expect(history.map((h) => h.ref)).toEqual([`sync-${second.batchId}`, `sync-${first.batchId}`]);

    expect(await deleteFileImport(ws + 1, second.batchId)).toBe(0); // another workspace: nothing
    expect(await deleteFileImport(ws, second.batchId)).toBe(1);
    const left = (
      await rows(
        "SELECT description FROM transactions WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY date",
        [ws],
      )
    ).rows;
    expect(left).toEqual([{ description: "שופרסל" }, { description: "פז" }]);
    expect((await listFileImports(ws)).map((h) => h.id)).toEqual([first.batchId]);
  });

  it("recognises a row a sync stored under the account identity hash", async () => {
    const account = (
      await createImportAccount(pg.owner, String(ws), {
        provider: "leumi",
        kind: "bank",
        number: "5555",
        label: "Leumi 5555",
        currency: "ILS",
      })
    ).account;
    const syncRunId = await createLegacySyncRun(ws, null);
    const hash = computeDedupHash({
      accountNumber: "5555",
      date: "2026-04-01",
      originalAmount: -75,
      originalCurrency: "ILS",
      description: "Book shop",
      accountIdentity: `${account.id}:${account.provider}`,
    });
    await rows(
      `INSERT INTO transactions
         (workspace_id, account_number, account_id, date, processed_date, original_amount, original_currency,
          charged_amount, description, type, status, provider, sync_run_id, dedup_hash, kind)
       VALUES ($1, '5555', $2, '2026-04-01', '2026-04-01', -75, 'ILS', -75, 'Book shop',
               'normal', 'completed', 'leumi', $3, $4, 'expense')`,
      [ws, account.id, syncRunId, hash],
    );
    const file = await insertFileImport(
      ws,
      "5555",
      [{ date: "2026-04-01", description: "Book shop", amount: -75, seq: 0 }],
      "bank",
    );
    expect(file.added).toBe(0);
  });

  it("reclassifies a card bill covered by purchases on the same card", async () => {
    await insertFileImport(ws, "Card coverage bank", [
      { date: "2026-04-10", description: "חיוב כרטיס אשראי", amount: -1000, seq: 1 },
    ]);
    await reclassifyWorkspace(ws);
    const bill = async () =>
      (
        await rows("SELECT kind FROM transactions WHERE account_number = $1", [
          "Card coverage bank",
        ])
      ).rows[0];
    expect(await bill()).toEqual({ kind: "expense" });

    await insertFileImport(
      ws,
      "Card coverage card",
      [
        { date: "2026-04-01", description: "Purchase A", amount: -400, seq: 1 },
        { date: "2026-04-03", description: "Purchase B", amount: -600, seq: 1 },
      ],
      "card",
    );
    await reclassifyWorkspace(ws);
    expect(await bill()).toEqual({ kind: "transfer" });
    await reclassifyWorkspace(ws);
    expect(await bill()).toEqual({ kind: "transfer" });
  });

  it("does not link a statement to a same-numbered account of another kind", async () => {
    const bank = (
      await createImportAccount(pg.owner, String(ws), {
        provider: "leumi",
        kind: "bank",
        number: "kind-1234",
        label: "Kind bank",
        currency: "ILS",
      })
    ).account;
    await insertFileImport(
      ws,
      "kind-1234",
      [{ date: "2026-07-01", description: "Card kind row", amount: -10, seq: 0 }],
      "card",
    );
    const row = (
      await rows(
        'SELECT account_id::text AS "accountId" FROM transactions WHERE workspace_id = $1 AND description = $2',
        [ws, "Card kind row"],
      )
    ).rows[0] as { accountId: string | null } | undefined;
    expect(row?.accountId).not.toBe(String(bank.id));
    expect(row?.accountId).toBeNull();
  });

  it("resolves a legacy statement in ILS, not a same-numbered USD account", async () => {
    const usd = (
      await createImportAccount(pg.owner, String(ws), {
        provider: "leumi",
        kind: "bank",
        number: "usd-77777",
        label: "USD account",
        currency: "USD",
      })
    ).account;
    await insertFileImport(
      ws,
      "usd-77777",
      [{ date: "2026-08-01", description: "Ils amount row", amount: -20, seq: 0 }],
      "bank",
    );
    const row = (
      await rows(
        'SELECT account_id::text AS "accountId" FROM transactions WHERE workspace_id = $1 AND description = $2',
        [ws, "Ils amount row"],
      )
    ).rows[0] as { accountId: string | null } | undefined;
    expect(row?.accountId).not.toBe(String(usd.id));
    const account = (
      await rows("SELECT provider, currency FROM accounts WHERE id = $1", [Number(row?.accountId)])
    ).rows[0];
    expect(account).toMatchObject({ provider: "file", currency: "ILS" });
  });
});
