import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ImportReason } from "@/lib/import/types";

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

let getDb: typeof import("@/server/db/index").getDb;
let resolveAccount: typeof import("@/server/db/queries/accounts").resolveAccount;
let saveImport: typeof import("@/server/lib/import/save").saveImport;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-save-reason-"));
  getDb = (await import("@/server/db/index")).getDb;
  ({ resolveAccount } = await import("@/server/db/queries/accounts"));
  ({ saveImport } = await import("@/server/lib/import/save"));
});

describe("saveImport fatal reason fallbacks", () => {
  it("uses the generic code and a null reason code when no single reason is fatal", () => {
    state.reasons = [{ code: "customFatal" } as unknown as ImportReason];
    const acc = resolveAccount(1, {
      provider: "leumi",
      kind: "bank",
      number: "reason-account",
      label: "Reason account",
      create: true,
    })!.account;
    const saved = saveImport({
      workspaceId: 1,
      accountId: acc.id,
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
          accountId: acc.id,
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
    expect(
      getDb()
        .prepare(
          "SELECT status, reason_code AS code, reason_detail AS detail FROM import_batch_rows WHERE batch_id = ?",
        )
        .get(saved.batchId),
    ).toEqual({ status: "error", code: null, detail: "customFatal" });
  });
});
