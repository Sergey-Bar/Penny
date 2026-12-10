-- A triggered price alert records when the household was actually told. The quote may cross the
-- threshold while Telegram is off, locked or in quiet hours; the alert stays triggered and the next
-- delivery records its timestamp.
ALTER TABLE price_alerts ADD COLUMN delivered_at TEXT;
