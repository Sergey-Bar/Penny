import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let ws1: number;
let ws2: number;
let seq = 0;

async function createWorkspace(name: string): Promise<number> {
  const row = await testDb.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id",
    [name, `onboarding-${++seq}`],
  );
  return Number(row!.id);
}

async function setGlobalSetting(key: string, value: string): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, value],
  );
}

async function getGlobalSetting(key: string): Promise<string | null> {
  const row = await testDb.owner.get<{ value: string }>(
    "SELECT value FROM settings WHERE key = $1",
    [key],
  );
  return row?.value ?? null;
}

async function setWorkspaceSetting(workspaceId: number, key: string, value: string) {
  await testDb.owner.query(
    `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [String(workspaceId), key, value],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_onboarding_progress");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  ws1 = Number(
    (await testDb.owner.get<{ id: string }>(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') RETURNING id::text AS id",
    ))!.id,
  );
  await testDb.owner.query(
    "SELECT setval(pg_get_serial_sequence('workspaces', 'id'), (SELECT MAX(id) FROM workspaces))",
  );
  ws2 = await createWorkspace("Second");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("per-workspace onboarding progress", () => {
  it("migrates the legacy global step once and resumes each workspace separately", async () => {
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
    await setGlobalSetting("onboarding_step", "connect");

    const first = await getOnboardingProgress(ws1);
    expect(first.currentStep).toBe("connect");
    expect(first.statuses.welcome).toBe("done");
    expect(first.statuses.profile).toBe("done");
    expect(first.statuses.connect).toBe("active");
    // New steps did not exist in the old flow; never claim they were completed.
    expect(first.statuses.household).toBe("skipped");
    expect(first.statuses.review).toBe("skipped");
    expect(first.statuses.essentials).toBe("skipped");
    expect(first.statuses.protect).toBe("skipped");

    // The legacy key is gone, so a second workspace starts at welcome instead of inheriting it.
    const second = await getOnboardingProgress(ws2);
    expect(second.currentStep).toBe("welcome");
    expect(second.statuses.welcome).toBe("active");
  });

  it("advances, skips, completes and resets without losing the workspace", async () => {
    const { getOnboardingProgress, setOnboardingStep, onboardingChecklist, resetOnboarding } =
      await import("@/server/db/queries/onboarding");

    await setOnboardingStep(ws1, "connect", "done");
    expect((await getOnboardingProgress(ws1)).currentStep).toBe("review");

    await setOnboardingStep(ws1, "review", "skipped");
    expect((await getOnboardingProgress(ws1)).currentStep).toBe("essentials");
    expect((await getOnboardingProgress(ws1)).statuses.review).toBe("skipped");
    expect((await onboardingChecklist(ws1)).some((item) => item.step === "protect")).toBe(true);

    const completed = await setOnboardingStep(ws1, "complete");
    expect(completed.completedAt).toBeTruthy();
    expect(completed.currentStep).toBe("done");

    const reset = await resetOnboarding(ws1);
    expect(reset.currentStep).toBe("welcome");
    expect(reset.completedAt).toBeNull();
  });

  it("keeps skipped optional steps on the home checklist", async () => {
    const { setOnboardingStep, onboardingChecklist } =
      await import("@/server/db/queries/onboarding");
    const fresh = await createWorkspace("Skipped checklist");
    await setOnboardingStep(fresh, "protect", "skipped");
    expect(await onboardingChecklist(fresh)).toContainEqual({
      step: "protect",
      status: "skipped",
    });
  });

  it("resets to welcome even before the first progress read", async () => {
    const { resetOnboarding } = await import("@/server/db/queries/onboarding");
    const fresh = await createWorkspace("Reset before read");
    await testDb.owner.query(
      `INSERT INTO bank_credentials
         (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES ($1, 'leumi', 'Existing', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea)`,
      [String(fresh)],
    );
    const reset = await resetOnboarding(fresh);
    expect(reset.currentStep).toBe("welcome");
    expect(reset.completedAt).toBeNull();
  });

  it("serves and validates the workspace-scoped API", async () => {
    const { GET, PUT } = await import("@/app/api/setup/onboarding/route");
    const headers = { "x-workspace-id": String(ws2), "content-type": "application/json" };
    const got = await GET(new Request("http://127.0.0.1/api/setup/onboarding", { headers }));
    expect(got.status).toBe(200);
    expect(await got.json()).toMatchObject({ workspaceId: ws2, enabled: true });

    const bad = await PUT(
      new Request("http://127.0.0.1/api/setup/onboarding", {
        method: "PUT",
        headers,
        body: JSON.stringify({ step: "nope" }),
      }),
    );
    expect(bad.status).toBe(400);

    const saved = await PUT(
      new Request("http://127.0.0.1/api/setup/onboarding", {
        method: "PUT",
        headers,
        body: JSON.stringify({ step: "profile", status: "done", answers: { household: "couple" } }),
      }),
    );
    expect(saved.status).toBe(200);
    expect((await saved.json()).progress).toMatchObject({
      workspaceId: ws2,
      currentStep: "household",
      answers: { household: "couple" },
    });
  });

  it("persists normalized legacy progress with the mapped step active", async () => {
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
    await setGlobalSetting("onboarding_step", "target");
    const ws = await createWorkspace("Legacy target");
    const progress = await getOnboardingProgress(ws);
    expect(progress.currentStep).toBe("essentials");
    expect(progress.statuses.essentials).toBe("active");
    const row = await testDb.owner.get<{ current_step: string; step_statuses: string }>(
      "SELECT current_step, step_statuses FROM onboarding_progress WHERE workspace_id = $1",
      [String(ws)],
    );
    expect(row?.current_step).toBe("essentials");
    expect(JSON.parse(row!.step_statuses)).toMatchObject({ essentials: "active" });
  });

  it("normalizes stored legacy keys and statuses, including a failed protect combo", async () => {
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");

    const done = await createWorkspace("Legacy statuses done");
    await testDb.owner.query(
      "INSERT INTO onboarding_progress (workspace_id, version, current_step, step_statuses, answers) VALUES ($1, 2, 'ai', $2, '{}')",
      [
        String(done),
        JSON.stringify({
          welcome: "done",
          profile: "done",
          connect: "done",
          essentials: "skipped",
          target: "done",
          protect: "skipped",
          lock: "done",
          backup: "done",
          remote: "done",
          mystery: "done",
        }),
      ],
    );
    const completedProtect = await getOnboardingProgress(done);
    expect(completedProtect.currentStep).toBe("protect");
    expect(completedProtect.statuses.essentials).toBe("done");
    expect(completedProtect.statuses.protect).toBe("done");

    const partial = await createWorkspace("Legacy protect partial");
    await testDb.owner.query(
      "INSERT INTO onboarding_progress (workspace_id, version, current_step, step_statuses, answers) VALUES ($1, 2, 'target', $2, '{}')",
      [
        String(partial),
        JSON.stringify({
          welcome: "done",
          profile: "done",
          connect: "done",
          target: "active",
          lock: "done",
          backup: "skipped",
          remote: "pending",
        }),
      ],
    );
    const partialProtect = await getOnboardingProgress(partial);
    expect(partialProtect.currentStep).toBe("essentials");
    expect(partialProtect.statuses.essentials).toBe("active");
    expect(partialProtect.statuses.protect).toBe("active");

    const broken = await createWorkspace("Broken statuses");
    await testDb.owner.query(
      "INSERT INTO onboarding_progress (workspace_id, version, current_step, step_statuses, answers) VALUES ($1, 2, 'welcome', 'not-json', '{}')",
      [String(broken)],
    );
    const fallback = await getOnboardingProgress(broken);
    expect(fallback.currentStep).toBe("welcome");
    expect(fallback.statuses.household).toBe("skipped");
  });

  it("keeps the legacy wizard available when the flag is off", async () => {
    const { onboardingStep, setOnboardingStep: setLegacyStep } =
      await import("@/server/lib/onboarding");
    await setWorkspaceSetting(ws2, "flag_onboarding_v2", "false");
    await setGlobalSetting("onboarding_step", "ai");
    expect(await onboardingStep(ws2)).toBe("protect");
    await setLegacyStep("connect", ws2);
    expect(await getGlobalSetting("onboarding_step")).toBe("connect");
    await setLegacyStep("complete", ws2);
    expect(await getGlobalSetting("onboarding_step")).toBe("complete");
    // No stored step and no data: the legacy path still starts at welcome.
    await setGlobalSetting("onboarding_step", "");
    expect(await onboardingStep(ws2)).toBe("welcome");
    // The default workspace argument is exercised too.
    expect(await onboardingStep()).toBeTypeOf("string");
    await setWorkspaceSetting(ws2, "flag_onboarding_v2", "true");
    await setLegacyStep("profile", ws2);
    const { setOnboardingStep } = await import("@/server/db/queries/onboarding");
    await setOnboardingStep(ws2, "connect", "active");
    expect(await onboardingStep(ws2)).toBe("connect");
  });

  it("ignores prototype keys in the legacy onboarding setting", async () => {
    const { setGlobalSetting } = await import("@/server/db/queries/settings");
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
    const ws3 = (await createWorkspace("Prototype legacy")).id;
    await setGlobalSetting("onboarding_step", "__proto__");
    expect(await getOnboardingProgress(ws3)).toMatchObject({ currentStep: "welcome" });
    await setGlobalSetting("onboarding_step", "");
  });
});
