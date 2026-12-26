-- Rules v2: multiple conditions, multiple actions, stop-on-match, priority and enabled flag.
-- Legacy columns stay nullable and are still populated for compatibility.
BEGIN;

ALTER TABLE "rules"
  ADD COLUMN IF NOT EXISTS "conditions_json" jsonb,
  ADD COLUMN IF NOT EXISTS "actions_json" jsonb,
  ADD COLUMN IF NOT EXISTS "match_mode" text NOT NULL DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS "stop_on_match" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "priority" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "enabled" boolean NOT NULL DEFAULT true;

ALTER TABLE "rules" ALTER COLUMN "field" DROP NOT NULL;
ALTER TABLE "rules" ALTER COLUMN "op" DROP NOT NULL;
ALTER TABLE "rules" ALTER COLUMN "value" DROP NOT NULL;

ALTER TABLE "rules" DROP CONSTRAINT IF EXISTS "chk_rules_1";
ALTER TABLE "rules" DROP CONSTRAINT IF EXISTS "chk_rules_2";
ALTER TABLE "rules" DROP CONSTRAINT IF EXISTS "chk_rules_3";
ALTER TABLE "rules" DROP CONSTRAINT IF EXISTS "chk_rules_5";

ALTER TABLE "rules"
  ADD CONSTRAINT "chk_rules_v2_match" CHECK ("match_mode" IN ('all', 'any'));

UPDATE "rules"
SET
  "conditions_json" = COALESCE(
    "conditions_json",
    jsonb_build_array(jsonb_build_object('field', "field", 'op', "op", 'value', "value"))
  ),
  "actions_json" = COALESCE(
    "actions_json",
    CASE
      WHEN "category_id" IS NULL AND "kind" IS NULL THEN '{}'::jsonb
      WHEN "category_id" IS NULL THEN jsonb_build_object('setKind', "kind")
      WHEN "kind" IS NULL THEN jsonb_build_object('setCategory', "category_id")
      ELSE jsonb_build_object('setCategory', "category_id", 'setKind', "kind")
    END
  )
WHERE "conditions_json" IS NULL OR "actions_json" IS NULL;

COMMIT;
