import { beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { recordProviderFailure, recordProviderSuccess } from "@/server/sync/provider-health";
import { STALE_AFTER_HOURS, sourceFreshness } from "@/server/sync/source-freshness";

const NOW = new Date("2026-12-10T12:00:00Z");
let workspaceId = 1;

function addCredential(provider: string): number {
  return Number(
    holder.db
      .prepare(
        `INSERT INTO bank_credentials
           (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
         VALUES (?, ?, '', ?, ?, ?)`,
      )
      .run(workspaceId, provider, Buffer.from("x"), Buffer.from("y"), Buffer.from("z"))
      .lastInsertRowid,
  );
}

function addRun(provider: string, status: "completed" | "failed", at: string): void {
  holder.db
    .prepare(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
       VALUES (?, ?, ?, ?, ?, '2026-01-01')`,
    )
    .run(workspaceId, provider, at, at, status);
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("Freshness").id;
});

describe("source freshness", () => {
  it("reports a recent success as fresh", () => {
    addRun("leumi", "completed", "2026-12-10 10:00:00");

    const rows = sourceFreshness(workspaceId, NOW);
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

  it("reports a success older than 48 hours as stale", () => {
    addRun("leumi", "completed", "2026-12-07 12:00:00");

    const [row] = sourceFreshness(workspaceId, NOW);
    expect(row.state).toBe("stale");
    expect(row.ageHours).toBe(72);
  });

  it("keeps a success exactly on the 48-hour boundary fresh", () => {
    addRun("leumi", "completed", "2026-12-08 12:00:00");

    expect(sourceFreshness(workspaceId, NOW)[0]).toMatchObject({ state: "fresh", ageHours: 48 });
  });

  it("reports a provider that was attempted but never completed as never", () => {
    addRun("leumi", "failed", "2026-12-10 10:00:00");

    expect(sourceFreshness(workspaceId, NOW)[0]).toMatchObject({
      state: "never",
      lastSuccessAt: null,
      ageHours: null,
    });
  });

  it("reports an active cooldown as an error even when an older success exists", () => {
    const credentialId = addCredential("hapoalim");
    addRun("hapoalim", "completed", "2026-12-10 10:00:00");
    recordProviderFailure(workspaceId, credentialId, "site_changed");

    const [row] = sourceFreshness(workspaceId, NOW);
    expect(row.state).toBe("error");
    expect(row.lastErrorCode).toBe("site_changed");
  });

  it("clears the error after a success and returns to fresh", () => {
    const credentialId = addCredential("hapoalim");
    addRun("hapoalim", "completed", "2026-12-10 10:00:00");
    recordProviderFailure(workspaceId, credentialId, "site_changed");
    recordProviderSuccess(workspaceId, credentialId);

    expect(sourceFreshness(workspaceId, NOW)[0]).toMatchObject({
      state: "fresh",
      lastErrorCode: null,
    });
  });

  it("lists every configured provider in a stable order", () => {
    addCredential("leumi");
    addCredential("hapoalim");
    addRun("max", "completed", "2026-12-10 10:00:00");

    expect(sourceFreshness(workspaceId, NOW).map((row) => row.provider)).toEqual([
      "hapoalim",
      "leumi",
      "max",
    ]);
  });

  it("does not treat a retryable network failure as an error without a cooldown", () => {
    const credentialId = addCredential("leumi");
    addRun("leumi", "completed", "2026-12-10 10:00:00");
    recordProviderFailure(workspaceId, credentialId, "network");

    const [row] = sourceFreshness(workspaceId, NOW);
    expect(row.state).toBe("fresh");
    expect(row.lastErrorCode).toBe("network");
  });
});
