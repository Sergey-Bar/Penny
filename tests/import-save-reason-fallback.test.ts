import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import type { ImportReason } from "@/lib/import/types";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

const state = vi.hoisted(() => ({
  reasons: [] as ImportReason[],
}));

vi.mock("@/lib/import/validate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/import/validate")>();
  return {
    ...actual,
    validateNormalizedRow: () => state.reasons,
    isFatal: (reasons: readonly ImportReason[]) => reasons === state.reasons,
  };
});

let pg: TestDatabase;
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let accountId = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_save_reason");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Default', 'default') ON CONFLICT DO NOTHING",
  );
  await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense') ON CONFLICT DO NOTHING`,
  );
  ({ saveImport } = await import("@/server/lib/import/save"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("saveImport fatal reason fallbacks", () => {
  it("uses the generic code and a null reason code when no single reason is fatal", async () => {
    const account = await pg.owner.query(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
       VALUES (1, 'leumi', 'bank', 'reason-account', 'Reason account', 'ILS')
       RETURNING id::text AS id`,
    );
    accountId = Number(account.rows[0].id);
    state.reasons = [{ code: "customFatal" } as unknown as ImportReason];
    const saved = await saveImport({
      workspaceId: 1,
      accountId,
      origin: "upload",
      rows: [
        {
          rowIndex: 1,
          date: "2024-11-11",
          processedDate: "2024-11-11",
          description: "Reason row",
          amount: 10,
          kind: "expense",
          signedAmount: -10,
          refund: false,
          accountId,
          categoryId: null,
          categorySource: "none",
          tags: [],
          owner: null,
          businessSharePct: 0,
          memo: null,
          originalAmount: 10,
          originalCurrency: "ILS",
          installmentNumber: null,
          installmentTotal: null,
          identifier: null,
          balance: null,
          kindSource: "sign",
          confidence: 0.9,
          reasons: [],
        },
      ],
    });
    expect(saved.rows[0]).toMatchObject({ status: "error", code: "error", detail: "customFatal" });
    const batchRow = (
      await pg.owner.query(
        "SELECT status, reason_code AS code, reason_detail AS detail FROM import_batch_rows WHERE batch_id = $1",
        [saved.batchId],
      )
    ).rows[0];
    expect(batchRow).toEqual({ status: "error", code: null, detail: "customFatal" });
  });
});
