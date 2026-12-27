import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { recordProviderFailure, recordProviderSuccess } from "@/server/sync/provider-health";
import { STALE_AFTER_HOURS, sourceFreshness } from "@/server/sync/source-freshness";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

const NOW = new Date("2026-12-10T12:00:00Z");
const workspaceId = 1;
let testDb: TestDatabase;

function pgTime(value: string): string {
  return `${value.replace(" ", "T")}Z`;
}

async function addCredential(provider: string): Promise<number> {
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO bank_credentials
       (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
     VALUES ($1, $2, '', $3, $4, $5)
     RETURNING id::text AS id`,
    [workspaceId, provider, Buffer.from("x"), Buffer.from("y"), Buffer.from("z")],
  );
  return Number(row!.id);
}

async function addRun(provider: string, status: "completed" | "failed", at: string): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, $2, $3::timestamptz, $3::timestamptz, $4, '2026-01-01')`,
    [workspaceId, provider, pgTime(at), status],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_source_freshness");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Freshness', 'freshness') ON CONFLICT (id) DO NOTHING",
    [workspaceId],
  );
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM provider_health");
  await testDb.owner.query("DELETE FROM sync_runs");
  await testDb.owner.query("DELETE FROM bank_credentials");
});

describe("source freshness", () => {
  it("reports a recent success as fresh", async () => {
    await addRun("leumi", "completed", "2026-12-10 10:00:00");

    const rows = await sourceFreshness(workspaceId, NOW);
    expect(rows).toEqual([
      {
        provider: "leumi",
        lastSuccessAt: "2026-12-10 10:00:00",
        lastErrorCode: null,
        state: "fresh",
        ageHours: 2,
        staleAfterHours: STALE_AFTER_HOURS,
      },
    ]);
  });

  it("reports a success older than 48 hours as stale", async () => {
    await addRun("leumi", "completed", "2026-12-07 12:00:00");

    const [row] = await sourceFreshness(workspaceId, NOW);
    expect(row.state).toBe("stale");
    expect(row.ageHours).toBe(72);
  });

  it("keeps a success exactly on the 48-hour boundary fresh", async () => {
    await addRun("leumi", "completed", "2026-12-08 12:00:00");

    expect((await sourceFreshness(workspaceId, NOW))[0]).toMatchObject({
      state: "fresh",
      ageHours: 48,
    });
  });

  it("reports a provider that was attempted but never completed as never", async () => {
    await addRun("leumi", "failed", "2026-12-10 10:00:00");

    expect((await sourceFreshness(workspaceId, NOW))[0]).toMatchObject({
      state: "never",
      lastSuccessAt: null,
      ageHours: null,
    });
  });

  it("reports an active cooldown as an error even when an older success exists", async () => {
    const credentialId = await addCredential("hapoalim");
    await addRun("hapoalim", "completed", "2026-12-10 10:00:00");
    await recordProviderFailure(workspaceId, credentialId, "site_changed");

    const [row] = await sourceFreshness(workspaceId, NOW);
    expect(row.state).toBe("error");
    expect(row.lastErrorCode).toBe("site_changed");
  });

  it("clears the error after a success and returns to fresh", async () => {
    const credentialId = await addCredential("hapoalim");
    await addRun("hapoalim", "completed", "2026-12-10 10:00:00");
    await recordProviderFailure(workspaceId, credentialId, "site_changed");
    await recordProviderSuccess(workspaceId, credentialId);

    expect((await sourceFreshness(workspaceId, NOW))[0]).toMatchObject({
      state: "fresh",
      lastErrorCode: null,
    });
  });

  it("lists every configured provider in a stable order", async () => {
    await addCredential("leumi");
    await addCredential("hapoalim");
    await addRun("max", "completed", "2026-12-10 10:00:00");

    expect((await sourceFreshness(workspaceId, NOW)).map((row) => row.provider)).toEqual([
      "hapoalim",
      "leumi",
      "max",
    ]);
  });

  it("does not treat a retryable network failure as an error without a cooldown", async () => {
    const credentialId = await addCredential("leumi");
    await addRun("leumi", "completed", "2026-12-10 10:00:00");
    await recordProviderFailure(workspaceId, credentialId, "network");

    const [row] = await sourceFreshness(workspaceId, NOW);
    expect(row.state).toBe("fresh");
    expect(row.lastErrorCode).toBe("network");
  });
});
