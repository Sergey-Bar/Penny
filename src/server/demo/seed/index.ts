import "server-only";

import type Database from "better-sqlite3";
import { israelToday } from "@/server/lib/date-utils";
import { isDemoMode } from "../mode";
import { ONBOARDING_STEPS } from "@/lib/onboarding";
import { RECOMMENDED_VERSION } from "@/lib/recommended-setup";
import { seedAccounts, seedConnections } from "./accounts";
import { seedAssets, seedPensionConnections } from "./assets";
import { seedBudgets, seedGoals, seedPlanned, seedTrackers } from "./budgets";
import { seedProfiles, seedSettings } from "./household";
import { seedInsurance } from "./insurance";
import { seedTransactions } from "./transactions";

/** Set once the demo rows are in, so a second request (or a restart) never seeds twice. */
const MARKER = "demo_seeded";

/**
 * Seeds the demo household into a fresh database. Returns true when it wrote rows.
 * Safe to call on every start: a marker and an existing transaction both stop it.
 */
export function ensureDemoData(db: Database.Database): boolean {
  if (!isDemoMode()) return false;
  if (db.prepare("SELECT 1 FROM settings WHERE key = ?").get(MARKER)) return false;
  if (db.prepare("SELECT 1 FROM transactions LIMIT 1").get()) {
    markSeeded(db);
    return false;
  }
  db.transaction(() => seed(db))();
  return true;
}

/**
 * Seeds an existing, freshly created workspace as the in-app demo. It writes only that
 * workspace's rows and settings; global AI, language and legacy onboarding stay untouched.
 */
export function seedDemoWorkspace(db: Database.Database, workspaceId: number): void {
  db.transaction(() => seedInto(db, workspaceId, israelToday(), false))();
  db.prepare(
    `INSERT INTO onboarding_progress
       (workspace_id, current_step, step_statuses, answers, completed_at, updated_at)
     VALUES (?, 'done', ?, '{}', datetime('now'), datetime('now'))
     ON CONFLICT(workspace_id) DO UPDATE SET
       current_step = 'done', step_statuses = excluded.step_statuses,
       completed_at = COALESCE(onboarding_progress.completed_at, datetime('now')),
       updated_at = datetime('now')`,
  ).run(workspaceId, JSON.stringify(Object.fromEntries(ONBOARDING_STEPS.map((s) => [s, "done"]))));
  db.prepare(
    `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
     VALUES (?, 'recommended_setup_version', ?, datetime('now'))
     ON CONFLICT(workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(workspaceId, String(RECOMMENDED_VERSION));
}

function markSeeded(db: Database.Database): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(MARKER, new Date().toISOString());
}

function seed(db: Database.Database): void {
  const ws = (
    db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number } | undefined
  )?.id;
  if (ws == null) throw new Error("demo seed needs the workspace created by the migrations");
  seedInto(db, ws, israelToday(), true);
}

function seedInto(db: Database.Database, ws: number, today: string, writeGlobals: boolean): void {
  db.prepare(
    "UPDATE workspaces SET name = ?, avatar_emoji = ?, updated_at = datetime('now') WHERE id = ?",
  ).run("משק בית דנה ויואב", "@fox", ws);

  seedProfiles(db, ws);
  seedSettings(db, ws, today, writeGlobals);
  // The connection rows first: every synced row is linked to the connection that brought it in.
  const credentials = seedConnections(db, ws, today);

  const categoryId = seedTransactions(db, ws, today, credentials);

  seedAccounts(db, ws);
  seedBudgets(db, ws, categoryId);
  seedPlanned(db, ws, today, categoryId);
  seedTrackers(db, ws, today, categoryId);
  seedInsurance(db, ws);
  seedAssets(db, ws, today);
  seedGoals(db, ws, today);
  seedPensionConnections(db, ws, today);

  db.prepare("UPDATE workspaces SET updated_at = datetime('now') WHERE id = ?").run(ws);
  if (writeGlobals) markSeeded(db);
}
