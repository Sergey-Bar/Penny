-- Watch-only public addresses: no private keys or exchange secrets.
CREATE TABLE watch_only_wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  network TEXT NOT NULL CHECK(network IN ('bitcoin','ethereum','solana')),
  address TEXT NOT NULL,
  balance REAL,
  price_usd REAL,
  value_usd REAL,
  cached_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(workspace_id, network, address)
);
CREATE INDEX idx_watch_only_wallets_ws ON watch_only_wallets(workspace_id);
