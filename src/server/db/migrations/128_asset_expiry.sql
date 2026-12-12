-- Vouchers, prepaid cards and gift balances expire; a manual cash asset can carry that date.
ALTER TABLE assets ADD COLUMN expires_on TEXT;
