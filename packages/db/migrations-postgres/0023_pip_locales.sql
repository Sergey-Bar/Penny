-- Pip answers in four languages; the baseline only allowed 'he' and 'en' (SQLite: 133_pip_locales.sql).
BEGIN;

ALTER TABLE "pip_threads" DROP CONSTRAINT "chk_pip_threads_1";
ALTER TABLE "pip_threads"
  ADD CONSTRAINT "chk_pip_threads_1" CHECK (locale IN ('he', 'en', 'ru', 'fr'));
ALTER TABLE "pip_briefings" DROP CONSTRAINT "chk_pip_briefings_1";
ALTER TABLE "pip_briefings"
  ADD CONSTRAINT "chk_pip_briefings_1" CHECK (locale IN ('he', 'en', 'ru', 'fr'));

COMMIT;
