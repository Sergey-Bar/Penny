ALTER TABLE accounts ADD COLUMN card_charge_day INTEGER CHECK(card_charge_day IS NULL OR (card_charge_day BETWEEN 1 AND 28));
ALTER TABLE accounts ADD COLUMN card_posting_days INTEGER NOT NULL DEFAULT 0 CHECK(card_posting_days BETWEEN 0 AND 30);
