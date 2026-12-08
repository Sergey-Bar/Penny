-- Ownership and origin on every balance sheet row. A household can record that a flat is 50% joint,
-- a car came as a gift, or an account is held for a parent, without inventing a second ledger.
ALTER TABLE assets ADD COLUMN ownership_share_pct REAL NOT NULL DEFAULT 100
  CHECK (ownership_share_pct >= 0 AND ownership_share_pct <= 100);
ALTER TABLE assets ADD COLUMN origin TEXT NOT NULL DEFAULT 'self'
  CHECK (origin IN ('self','joint','gift','inherited','other'));

ALTER TABLE accounts ADD COLUMN ownership_share_pct REAL NOT NULL DEFAULT 100
  CHECK (ownership_share_pct >= 0 AND ownership_share_pct <= 100);
ALTER TABLE accounts ADD COLUMN origin TEXT NOT NULL DEFAULT 'self'
  CHECK (origin IN ('self','joint','gift','inherited','other'));
