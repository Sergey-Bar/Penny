import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let db: ReturnType<typeof import("@/server/db").getDb>;
let ws1: number;
let ws2: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-onboarding-"));
  db = (await import("@/server/db")).getDb();
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db);
  ws1 = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws2 = createWorkspace("Second").id;
});

describe("per-workspace onboarding progress", () => {
  it("migrates the legacy global step once and resumes each workspace separately", async () => {
    const { setGlobalSetting } = await import("@/server/db/queries/settings");
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
    setGlobalSetting("onboarding_step", "connect");

    const first = getOnboardingProgress(ws1);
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
    const second = getOnboardingProgress(ws2);
    expect(second.currentStep).toBe("welcome");
    expect(second.statuses.welcome).toBe("active");
  });

  it("advances, skips, completes and resets without losing the workspace", async () => {
    const { getOnboardingProgress, setOnboardingStep, onboardingChecklist, resetOnboarding } =
      await import("@/server/db/queries/onboarding");

    setOnboardingStep(ws1, "connect", "done");
    expect(getOnboardingProgress(ws1).currentStep).toBe("review");

    setOnboardingStep(ws1, "review", "skipped");
    expect(getOnboardingProgress(ws1).currentStep).toBe("essentials");
    expect(getOnboardingProgress(ws1).statuses.review).toBe("skipped");
    expect(onboardingChecklist(ws1).some((item) => item.step === "protect")).toBe(true);

    const completed = setOnboardingStep(ws1, "complete");
    expect(completed.completedAt).toBeTruthy();
    expect(completed.currentStep).toBe("done");

    const reset = resetOnboarding(ws1);
    expect(reset.currentStep).toBe("welcome");
    expect(reset.completedAt).toBeNull();
  });

  it("keeps skipped optional steps on the home checklist", async () => {
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const { setOnboardingStep, onboardingChecklist } =
      await import("@/server/db/queries/onboarding");
    const fresh = createWorkspace("Skipped checklist");
    setOnboardingStep(fresh.id, "protect", "skipped");
    expect(onboardingChecklist(fresh.id)).toContainEqual({ step: "protect", status: "skipped" });
  });

  it("resets to welcome even before the first progress read", async () => {
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const { insertCashExpense } = await import("@/server/db/queries/transactions");
    const { resetOnboarding } = await import("@/server/db/queries/onboarding");
    const fresh = createWorkspace("Reset before read");
    insertCashExpense(fresh.id, -5, "existing", "2026-12-01", null);
    const reset = resetOnboarding(fresh.id);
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
    const { setGlobalSetting } = await import("@/server/db/queries/settings");
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
    setGlobalSetting("onboarding_step", "target");
    const ws = createWorkspace("Legacy target");
    const progress = getOnboardingProgress(ws.id);
    expect(progress.currentStep).toBe("essentials");
    expect(progress.statuses.essentials).toBe("active");
    const row = db
      .prepare("SELECT current_step, step_statuses FROM onboarding_progress WHERE workspace_id = ?")
      .get(ws.id) as { current_step: string; step_statuses: string };
    expect(row.current_step).toBe("essentials");
    expect(JSON.parse(row.step_statuses)).toMatchObject({ essentials: "active" });
  });

  it("normalizes stored legacy keys and statuses, including a failed protect combo", async () => {
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");

    const done = createWorkspace("Legacy statuses done");
    db.prepare(
      "INSERT INTO onboarding_progress (workspace_id, version, current_step, step_statuses, answers) VALUES (?, 2, 'ai', ?, '{}')",
    ).run(
      done.id,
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
    );
    const completedProtect = getOnboardingProgress(done.id);
    expect(completedProtect.currentStep).toBe("protect");
    expect(completedProtect.statuses.essentials).toBe("done");
    expect(completedProtect.statuses.protect).toBe("done");

    const partial = createWorkspace("Legacy protect partial");
    db.prepare(
      "INSERT INTO onboarding_progress (workspace_id, version, current_step, step_statuses, answers) VALUES (?, 2, 'target', ?, '{}')",
    ).run(
      partial.id,
      JSON.stringify({
        welcome: "done",
        profile: "done",
        connect: "done",
        target: "active",
        lock: "done",
        backup: "skipped",
        remote: "pending",
      }),
    );
    const partialProtect = getOnboardingProgress(partial.id);
    expect(partialProtect.currentStep).toBe("essentials");
    expect(partialProtect.statuses.essentials).toBe("active");
    expect(partialProtect.statuses.protect).toBe("active");

    const broken = createWorkspace("Broken statuses");
    db.prepare(
      "INSERT INTO onboarding_progress (workspace_id, version, current_step, step_statuses, answers) VALUES (?, 2, 'welcome', 'not-json', '{}')",
    ).run(broken.id);
    const fallback = getOnboardingProgress(broken.id);
    expect(fallback.currentStep).toBe("welcome");
    expect(fallback.statuses.household).toBe("skipped");
  });

  it("keeps the legacy wizard available when the flag is off", async () => {
    const { setWorkspaceSetting, setGlobalSetting, getGlobalSetting } =
      await import("@/server/db/queries/settings");
    const { onboardingStep, setOnboardingStep: setLegacyStep } =
      await import("@/server/lib/onboarding");
    setWorkspaceSetting(ws2, "flag_onboarding_v2", "false");
    setGlobalSetting("onboarding_step", "ai");
    expect(onboardingStep(ws2)).toBe("protect");
    setLegacyStep("connect", ws2);
    expect(getGlobalSetting("onboarding_step")).toBe("connect");
    setLegacyStep("complete", ws2);
    expect(getGlobalSetting("onboarding_step")).toBe("complete");
    // No stored step and no data: the legacy path still starts at welcome.
    setGlobalSetting("onboarding_step", "");
    expect(onboardingStep(ws2)).toBe("welcome");
    // The default workspace argument is exercised too.
    expect(onboardingStep()).toBeTypeOf("string");
    setWorkspaceSetting(ws2, "flag_onboarding_v2", "true");
    setLegacyStep("profile", ws2);
    const { setOnboardingStep } = await import("@/server/db/queries/onboarding");
    setOnboardingStep(ws2, "connect", "active");
    expect(onboardingStep(ws2)).toBe("connect");
  });

  it("ignores prototype keys in the legacy onboarding setting", async () => {
    const { setGlobalSetting } = await import("@/server/db/queries/settings");
    const { createWorkspace } = await import("@/server/db/queries/workspaces");
    const { getOnboardingProgress } = await import("@/server/db/queries/onboarding");
    const ws3 = createWorkspace("Prototype legacy").id;
    setGlobalSetting("onboarding_step", "__proto__");
    expect(getOnboardingProgress(ws3)).toMatchObject({ currentStep: "welcome" });
    setGlobalSetting("onboarding_step", "");
  });
});
