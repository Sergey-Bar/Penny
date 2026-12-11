-- Explicit household consent record for a stored bank credential.
ALTER TABLE bank_credentials ADD COLUMN consented_at TEXT;
ALTER TABLE bank_credentials ADD COLUMN consented_by TEXT;
