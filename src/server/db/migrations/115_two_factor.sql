-- Optional second factor for household sign-in. TOTP is the default; recovery codes are stored
-- hashed so a database copy does not reveal them. Challenges are short-lived and attempt-limited.
ALTER TABLE app_users ADD COLUMN totp_secret TEXT;
ALTER TABLE app_users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE app_users ADD COLUMN totp_last_step INTEGER;
ALTER TABLE app_users ADD COLUMN totp_recovery TEXT;
ALTER TABLE app_users ADD COLUMN totp_enabled_at TEXT;

CREATE TABLE two_factor_challenges (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  ip TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_two_factor_challenges_expires ON two_factor_challenges(expires_at);
