import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// HH-14 / HH-20: a linked member must never see another profile's private account, while the
// owner sees the whole household and totals-only accounts still count toward the totals.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-privacy-route-"));

let db: import("better-sqlite3").Database;
let testDb: TestDatabase;
let ws = 0;
let memberCookie = "";
let adminCookie = "";
let memberId = 0;
let adminId = 0;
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
  testDb = await createTestDatabase("penny_privacy_overview");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Privacy', 'privacy')",
    [ws],
  );

  const runId = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  await testDb.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, $2, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
    [runId, ws],
  );

  const category = async (name: string) => {
    const id = Number(
      db
        .prepare(
          "INSERT INTO categories (workspace_id, name, color, kind) VALUES (?, ?, '#111111', 'expense')",
        )
        .run(ws, name).lastInsertRowid,
    );
    await testDb.owner.query(
      "INSERT INTO categories (id, workspace_id, name, color, kind) VALUES ($1, $2, $3, '#111111', 'expense')",
      [id, ws, name],
    );
    return id;
  };
  secretCategory = await category("Secret");
  totalCategory = await category("Totals only");
  ownCategory = await category("Dana own");
  sharedCategory = await category("Household shared");

  const account = async (number: string, label: string) => {
    const id = Number(
      db
        .prepare(
          `INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (?, 'leumi', 'bank', ?, ?)`,
        )
        .run(ws, number, label).lastInsertRowid,
    );
    await testDb.owner.query(
      "INSERT INTO accounts (id, workspace_id, provider, kind, number, label) VALUES ($1, $2, 'leumi', 'bank', $3, $4)",
      [id, ws, number, label],
    );
    return id;
  };
  const secret = await account("111", "Partner private");
  const total = await account("222", "Partner totals");
  const own = await account("333", "Dana private");
  await account("444", "Household shared");

  const share = async (accountId: number, owner: string | null, visibility: string) => {
    db.prepare(
      "INSERT INTO account_shares (workspace_id, account_id, owner_member_id, visibility) VALUES (?, ?, ?, ?)",
    ).run(ws, accountId, owner, visibility);
    await testDb.owner.query(
      "INSERT INTO account_shares (workspace_id, account_id, owner_member_id, visibility) VALUES ($1, $2, $3, $4)",
      [ws, accountId, owner, visibility],
    );
  };
  await share(secret, "partner", "private");
  await share(total, "partner", "totals");
  await share(own, "dana", "private");

  const date = await today();
  let sequence = 0;
  const txn = async (accountNumber: string, amount: number, categoryId: number) => {
    const dedup = `privacy-${sequence++}`;
    db.prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, dedup_sequence, kind, category_id)
       VALUES (?, ?, ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, 'expense', ?)`,
    ).run(
      ws,
      accountNumber,
      date,
      date,
      amount,
      amount,
      `privacy-${sequence}`,
      runId,
      dedup,
      0,
      categoryId,
    );
    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, dedup_sequence, kind, flow_type, category_id)
       VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', 'Synthetic', 'normal', 'completed',
         'leumi', $5, $6, 0, 'expense', 'expense', $7)`,
      [ws, accountNumber, date, amount, runId, dedup, categoryId],
    );
  };
  await txn("111", -100, secretCategory);
  await txn("222", -50, totalCategory);
  await txn("333", -25, ownCategory);
  await txn("444", -10, sharedCategory);

  const dana = await createUser("Dana", "dana-privacy", "correct-horse-battery", false);
  const admin = await createUser("Owner", "owner-privacy", "correct-horse-battery", true);
  await testDb.owner.query(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, $2, 'editor')",
    [dana, ws],
  );
  await testDb.owner.query(
    "INSERT INTO workspace_member_links (user_id, workspace_id, member_id) VALUES ($1, $2, 'dana')",
    [dana, ws],
  );
  memberId = dana;
  adminId = admin;
  memberCookie = `penny-user=${await newSession(dana)}`;
  adminCookie = `penny-user=${await newSession(admin)}`;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
  db?.close();
});

const getOverview = async (cookie: string, userId: number, isAdmin: boolean) => {
  const { GET } = await import("@/app/api/overview/route");
  const headers = new Headers({
    cookie,
    "x-workspace-id": String(ws),
    "x-penny-access": "1",
    "x-penny-user": String(userId),
    "x-penny-user-name": isAdmin ? "Owner" : "Dana",
    "x-penny-user-username": isAdmin ? "owner-privacy" : "dana-privacy",
    "x-penny-user-admin": isAdmin ? "1" : "0",
    "x-penny-role": isAdmin ? "admin" : "editor",
  });
  const response = await GET(
    new Request(`http://localhost/api/overview?period=month&offset=0`, { headers }),
  );
  expect(response.status).toBe(200);
  return (await response.json()) as {
    totals: { expenses: number };
    categories: { name: string; spent: number }[];
  };
};

describe("overview route privacy", () => {
  it("keeps a partner's private account out of a member's totals and categories", async () => {
    const payload = await getOverview(memberCookie, memberId, false);
    expect(payload.totals.expenses).toBe(85);
    expect(payload.categories.find((row) => row.name === "Secret")).toBeUndefined();
    expect(payload.categories.find((row) => row.name === "Totals only")?.spent).toBe(50);
  });

  it("gives the owner the full household total", async () => {
    const payload = await getOverview(adminCookie, adminId, true);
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
