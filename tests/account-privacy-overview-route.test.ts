import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// HH-14 / HH-20: a linked member must never see another profile's private account, while the
// owner sees the whole household and totals-only accounts still count toward the totals.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-privacy-route-"));

let db: import("better-sqlite3").Database;
let ws = 0;
let memberCookie = "";
let adminCookie = "";
let secretCategory = 0;
let totalCategory = 0;
let ownCategory = 0;
let sharedCategory = 0;

const today = () => import("@/server/lib/date-utils").then((m) => m.israelToday());

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { createUser, newSession } = await import("@/server/lib/user-access");
  ws = createWorkspace("Privacy routes").id;

  const runId = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );

  const category = (name: string) =>
    Number(
      db
        .prepare(
          "INSERT INTO categories (workspace_id, name, color, kind) VALUES (?, ?, '#111111', 'expense')",
        )
        .run(ws, name).lastInsertRowid,
    );
  secretCategory = category("Secret");
  totalCategory = category("Totals only");
  ownCategory = category("Dana own");
  sharedCategory = category("Household shared");

  const account = (number: string, label: string) =>
    Number(
      db
        .prepare(
          "INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (?, 'leumi', 'bank', ?, ?)",
        )
        .run(ws, number, label).lastInsertRowid,
    );
  const secret = account("111", "Partner private");
  const total = account("222", "Partner totals");
  const own = account("333", "Dana private");
  account("444", "Household shared");

  const share = (accountId: number, owner: string | null, visibility: string) =>
    db
      .prepare(
        "INSERT INTO account_shares (workspace_id, account_id, owner_member_id, visibility) VALUES (?, ?, ?, ?)",
      )
      .run(ws, accountId, owner, visibility);
  share(secret, "partner", "private");
  share(total, "partner", "totals");
  share(own, "dana", "private");

  const date = await today();
  let sequence = 0;
  const txn = (accountNumber: string, amount: number, categoryId: number) =>
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, dedup_sequence, kind, category_id)
         VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, 'expense', ?)`,
      )
      .run(
        ws,
        accountNumber,
        date,
        date,
        amount,
        amount,
        `privacy-${sequence}`,
        runId,
        `privacy-${sequence++}`,
        0,
        categoryId,
      );
  txn("111", -100, secretCategory);
  txn("222", -50, totalCategory);
  txn("333", -25, ownCategory);
  txn("444", -10, sharedCategory);

  const dana = createUser("Dana", "dana-privacy", "correct-horse-battery", false);
  const admin = createUser("Owner", "owner-privacy", "correct-horse-battery", true);
  db.prepare(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES (?, ?, 'editor')",
  ).run(dana, ws);
  db.prepare(
    "INSERT INTO workspace_member_links (user_id, workspace_id, member_id) VALUES (?, ?, 'dana')",
  ).run(dana, ws);
  memberCookie = `penny-user=${newSession(dana)}`;
  adminCookie = `penny-user=${newSession(admin)}`;
});

const getOverview = async (cookie: string) => {
  const { GET } = await import("@/app/api/overview/route");
  const response = await GET(
    new Request(`http://localhost/api/overview?period=month&offset=0`, {
      headers: { cookie, "x-workspace-id": String(ws) },
    }),
  );
  expect(response.status).toBe(200);
  return (await response.json()) as {
    totals: { expenses: number };
    categories: { name: string; spent: number }[];
  };
};

describe("overview route privacy", () => {
  it("keeps a partner's private account out of a member's totals and categories", async () => {
    const payload = await getOverview(memberCookie);
    expect(payload.totals.expenses).toBe(85);
    expect(payload.categories.find((row) => row.name === "Secret")).toBeUndefined();
    expect(payload.categories.find((row) => row.name === "Totals only")?.spent).toBe(50);
  });

  it("gives the owner the full household total", async () => {
    const payload = await getOverview(adminCookie);
    expect(payload.totals.expenses).toBe(185);
    expect(payload.categories.find((row) => row.name === "Secret")?.spent).toBe(100);
  });

  it("rejects prototype keys as period kinds", async () => {
    const { GET } = await import("@/app/api/overview/route");
    for (const period of ["__proto__", "constructor", "toString"]) {
      const response = await GET(
        new Request(`http://localhost/api/overview?period=${period}`, {
          headers: { cookie: adminCookie, "x-workspace-id": String(ws) },
        }),
      );
      expect(response.status).toBe(400);
    }
  });
});
