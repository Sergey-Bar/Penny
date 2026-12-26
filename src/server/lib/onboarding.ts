import "server-only";

import {
  isOnboardingV2Enabled,
  onboardingStep as repoOnboardingStep,
  setOnboardingStep as setProgressStep,
  type SqlClient,
} from "@penny/db";
import type { OnboardingStep } from "@/lib/onboarding";
import { requireV3Database } from "@/server/v3/db";

const KEY = "onboarding_step";

async function firstWorkspaceId(client: SqlClient): Promise<number> {
  const row = await client.get<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id LIMIT 1",
  );
  if (!row) throw new Error("No workspace exists in PostgreSQL.");
  return Number(row.id);
}

/**
 * Where first-run onboarding stands for a workspace: a step to resume, or null when it is finished,
 * skipped, or never needed. With the v2 flag off, the legacy global key keeps the old wizard usable
 * for support.
 */
export async function onboardingStep(workspaceId?: number): Promise<OnboardingStep | null> {
  const client = requireV3Database();
  const ws = workspaceId ?? (await firstWorkspaceId(client));
  return repoOnboardingStep(client, String(ws));
}

/** A step to resume from, or "complete" (finished or skipped). */
export async function setOnboardingStep(
  step: OnboardingStep | "complete",
  workspaceId?: number,
): Promise<void> {
  const client = requireV3Database();
  const ws = workspaceId ?? (await firstWorkspaceId(client));
  if (await isOnboardingV2Enabled(client, String(ws))) {
    await setProgressStep(client, String(ws), step, step === "complete" ? "done" : "active");
    return;
  }
  await client.query(
    `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()`,
    [KEY, step],
  );
}
