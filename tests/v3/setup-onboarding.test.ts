import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-onboarding-"));

import {
  applyRecommendedSetup,
  createPgClient,
  etlAll,
  getAppSettings,
  getOnboardingProgress,
  getSetupStatus,
  isOnboardingV2Enabled,
  onboardingChecklist,
  onboardingStep,
  resetOnboarding,
  runPostgresMigrations,
  setOnboardingStep,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let ws = 0;
let other = 0;

describe("v3 setup and onboarding", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_onboarding_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    ws = createWorkspace("Onboarding v3").id;
    other = createWorkspace("Onboarding other").id;
    await etlAll(client, sqlite, { source: "sqlite:onboarding-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("creates progress from settings and matches the legacy shape", async () => {
    const legacyQueries = await import("@/server/db/queries/onboarding");
    const legacy = legacyQueries.getOnboardingProgress(ws);
    const actual = await getOnboardingProgress(client, String(ws));
    expect(actual).toEqual(legacy);
    expect(actual.currentStep).toBe("welcome");
    expect(await isOnboardingV2Enabled(client, String(ws))).toBe(true);
    expect(await onboardingStep(client, String(ws))).toBe("welcome");
  });

  it("sets steps, records events and audit rows, and resets safely", async () => {
    const saved = await setOnboardingStep(client, String(ws), "profile", "done", {
      household: "couple",
    });
    expect(saved.currentStep).toBe("household");
    expect(saved.statuses.profile).toBe("done");
    expect(saved.answers.household).toBe("couple");
    const checklist = await onboardingChecklist(client, String(ws));
    expect(checklist.some((item) => item.step === "household")).toBe(true);

    const skipped = await setOnboardingStep(client, String(ws), "household", "skipped");
    expect(skipped.statuses.household).toBe("skipped");
    const complete = await setOnboardingStep(client, String(ws), "complete", "done");
    expect(complete.currentStep).toBe("done");
    expect(complete.completedAt).not.toBeNull();
    expect(await onboardingStep(client, String(ws))).toBeNull();

    const events = await client.all<{ event: string }>(
      "SELECT event FROM onboarding_events WHERE workspace_id = $1 ORDER BY id",
      [String(ws)],
    );
    expect(events.map((e) => e.event)).toContain("skip");
    expect(events.map((e) => e.event)).toContain("complete");
    const audits = await client.all<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'onboarding.step.update'",
      [String(ws)],
    );
    expect(audits.length).toBeGreaterThanOrEqual(3);

    const reset = await resetOnboarding(client, String(ws));
    expect(reset.currentStep).toBe("welcome");
    expect(reset.completedAt).toBeNull();
    expect(reset.statuses).toEqual({ welcome: "active", household: "skipped" });
    expect(await isOnboardingV2Enabled(client, String(other))).toBe(true);
  });

  it("reads setup status for bank and AI without crossing workspaces", async () => {
    await client.query(
      `INSERT INTO bank_credentials
         (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES ($1, 'leumi', 'Main', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea)`,
      [String(ws)],
    );
    await client.query(
      "INSERT INTO settings (key, value, updated_at) VALUES ('ai_provider', 'ollama', now()) ON CONFLICT (key) DO UPDATE SET value = 'ollama'",
    );
    expect(await getSetupStatus(client, String(ws))).toEqual({
      isConfigured: true,
      hasBankCredentials: true,
      hasAIProvider: true,
    });
    expect(await getSetupStatus(client, String(other))).toEqual({
      isConfigured: false,
      hasBankCredentials: false,
      hasAIProvider: true,
    });
  });

  it("applies the recommended preset atomically with audit and settings parity", async () => {
    const applied = await applyRecommendedSetup(client, String(other), {
      plan: {
        allocation: { equity: 70, bonds: 20, cash: 10 },
        emergencyMonths: 6,
        retirementAge: 67,
        monthStartDay: 10,
      },
      settings: {
        paydayDay: 10,
        monthsToSync: 6,
        autoSyncEnabled: true,
        autoSyncTime: "06:00",
        billReminderDays: 3,
        notifyQuietEnabled: true,
        notifyQuietStart: "22:00",
        notifyQuietEnd: "07:00",
        notifyDigest: true,
        notifyDesktop: true,
        monthlyTarget: 12000,
        recommendedSetupVersion: 1,
      },
    });
    expect(applied.plan).toMatchObject({
      allocation: { equity: 70, bonds: 20, cash: 10 },
      emergencyMonths: 6,
      monthStartDay: 10,
    });
    const settings = await getAppSettings(client, String(other));
    expect(settings).toMatchObject({
      paydayDay: 10,
      monthsToSync: 6,
      billReminderDays: 3,
      notifyQuietEnabled: true,
      monthlyTarget: 12000,
      recommendedSetupVersion: 1,
    });
    const audit = await client.get<{ action: string }>(
      "SELECT action FROM audit_log WHERE workspace_id = $1 AND action = 'setup.recommended.apply'",
      [String(other)],
    );
    expect(audit?.action).toBe("setup.recommended.apply");
    expect(await getAppSettings(client, String(ws))).not.toMatchObject({ paydayDay: 10 });
  });
});
