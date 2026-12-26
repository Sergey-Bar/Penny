-- Pip answers in four languages; 083 only allowed 'he' and 'en'. SQLite cannot alter a CHECK, so both
-- tables are rebuilt with the same columns, rows and indexes.
CREATE TABLE pip_threads_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  profile_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'he' CHECK (locale IN ('he', 'en', 'ru', 'fr')),
  autonomy_level INTEGER NOT NULL DEFAULT 0 CHECK (autonomy_level BETWEEN 0 AND 4),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_message_at TEXT
);
INSERT INTO pip_threads_new (
  id, workspace_id, profile_id, title, locale, autonomy_level, status, created_at, updated_at, last_message_at
)
SELECT
  id, workspace_id, profile_id, title, locale, autonomy_level, status, created_at, updated_at, last_message_at
FROM pip_threads;
DROP TABLE pip_threads;
ALTER TABLE pip_threads_new RENAME TO pip_threads;
CREATE INDEX idx_pip_threads_workspace_updated
  ON pip_threads(workspace_id, status, last_message_at DESC, id DESC);
CREATE INDEX idx_pip_threads_profile ON pip_threads(workspace_id, profile_id);

CREATE TABLE pip_briefings_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  as_of TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'he' CHECK (locale IN ('he', 'en', 'ru', 'fr')),
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'failed', 'feedback')),
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'telegram', 'email', 'push')),
  delivered_at TEXT,
  feedback TEXT CHECK (feedback IN ('helpful', 'not_helpful', 'acted', 'dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO pip_briefings_new (
  id, workspace_id, as_of, locale, payload_json, status, channel, delivered_at, feedback, created_at
)
SELECT
  id, workspace_id, as_of, locale, payload_json, status, channel, delivered_at, feedback, created_at
FROM pip_briefings;
DROP TABLE pip_briefings;
ALTER TABLE pip_briefings_new RENAME TO pip_briefings;
CREATE UNIQUE INDEX idx_pip_briefings_unique
  ON pip_briefings(workspace_id, as_of, channel, locale);
CREATE INDEX idx_pip_briefings_workspace_created
  ON pip_briefings(workspace_id, created_at DESC);
