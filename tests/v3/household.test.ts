import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-household-"));

import {
  createProfile,
  createPersonLoan,
  createPgClient,
  deleteProfile,
  getHouseholdShares,
  getPersonLoans,
  getProfile,
  getRoommates,
  listProfiles,
  listResourceSnapshots,
  runPostgresMigrations,
  setAccountShare,
  takeResourceSnapshot,
  updateProfile,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let ws = 0;
let other = 0;

describe("v3 household profiles shares loans snapshots", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_household_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    ws = createWorkspace("Household v3").id;
    other = createWorkspace("Household other").id;
    await etlAll(client, sqlite, { source: "sqlite:household-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("manages profiles with workspace isolation and audit", async () => {
    const created = await createProfile(client, String(ws), "Dana", { avatarEmoji: "🦊" });
    expect(created).toMatchObject({ name: "Dana", avatarEmoji: "🦊" });
    expect(await getProfile(client, String(ws), created.id)).toEqual(created);
    expect(await getProfile(client, String(other), created.id)).toBeNull();
    const updated = await updateProfile(client, String(ws), created.id, "Dana B", {
      avatarEmoji: "🐱",
    });
    expect(updated).toMatchObject({ name: "Dana B", avatarEmoji: "🐱" });
    expect((await listProfiles(client, String(ws))).some((p) => p.id === created.id)).toBe(true);
    expect((await listProfiles(client, String(other))).some((p) => p.id === created.id)).toBe(
      false,
    );
    await createProfile(client, String(ws), "Keep");
    await deleteProfile(client, String(ws), created.id);
    expect(await getProfile(client, String(ws), created.id)).toBeNull();
    const audits = await client.all<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 ORDER BY id",
      [String(ws)],
    );
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining(["profile.create", "profile.update", "profile.delete"]),
    );
  });

  it("manages person loans, shares, snapshots and roommates", async () => {
    expect(await getPersonLoans(client, String(ws))).toMatchObject({
      totals: { lent: 0, borrowed: 0, net: 0 },
    });
    const loanId = await createPersonLoan(client, String(ws), {
      person: "Noa",
      direction: "lent",
      principal: 1000,
      currency: "ILS",
      startDate: "2026-01-01",
      note: null,
    });
    expect(loanId).toBeGreaterThan(0);
    const loans = await getPersonLoans(client, String(ws));
    expect(loans.loans.length).toBeGreaterThanOrEqual(1);
    expect(loans.totals.lent).toBe(1000);
    expect((await getPersonLoans(client, String(other))).loans).toHaveLength(0);

    const shares = await getHouseholdShares(client, String(ws));
    expect(Array.isArray(shares.accounts)).toBe(true);
    if (shares.accounts[0]) {
      const saved = await setAccountShare(
        client,
        String(ws),
        shares.accounts[0].id,
        "private",
        null,
      );
      expect(saved?.visibility).toBe("private");
      expect((await getHouseholdShares(client, String(ws))).accounts[0]?.visibility).toBe(
        "private",
      );
    }

    expect(await listResourceSnapshots(client, String(ws))).toEqual([]);
    const snap = await takeResourceSnapshot(client, String(ws), "Baseline");
    expect(snap.label).toBe("Baseline");
    expect(await listResourceSnapshots(client, String(ws))).toHaveLength(1);
    expect(await listResourceSnapshots(client, String(other))).toHaveLength(0);

    const roommates = await getRoommates(client, String(ws));
    expect(roommates).toBeTruthy();
  });
});
