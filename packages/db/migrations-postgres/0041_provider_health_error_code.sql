-- provider_health.last_error_code stores a stable code ("auth", "site_changed", ...), not a
-- timestamp; the baseline typed it timestamptz, which rejects every real provider error code.
ALTER TABLE provider_health ALTER COLUMN last_error_code TYPE text USING last_error_code::text;
