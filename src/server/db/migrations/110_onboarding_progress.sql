-- Per-workspace onboarding progress and a local-only step journal. No names, merchants,
-- amounts or free text: the event table is safe to inspect and is pruned after 90 days.
CREATE TABLE onboarding_progress (
  workspace_id INTEGER PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 2,
  current_step TEXT NOT NULL DEFAULT 'welcome',
  step_statuses TEXT NOT NULL DEFAULT '{}',
  answers TEXT NOT NULL DEFAULT '{}',
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  skipped_at TEXT
);

CREATE TABLE onboarding_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('enter', 'complete', 'skip', 'leave')),
  duration_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX onboarding_events_workspace_time
  ON onboarding_events (workspace_id, created_at);
