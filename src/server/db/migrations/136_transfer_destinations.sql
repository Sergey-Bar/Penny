ALTER TABLE transactions ADD COLUMN destination_id INTEGER;
CREATE TABLE transfer_destinations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'person',
  tracked INTEGER NOT NULL DEFAULT 0 CHECK(tracked IN (0,1)),
  asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
  archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_transfer_destinations_ws ON transfer_destinations(workspace_id);
CREATE INDEX idx_transactions_destination ON transactions(workspace_id, destination_id);
