-- Rules v2: multiple conditions, ordered actions, stop-on-match, priority and an enabled flag.
-- Legacy single-condition columns stay for rollback/read compatibility; they are filled from the
-- new JSON columns when a v2 rule is written.
CREATE TABLE rules_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  field TEXT CHECK(field IS NULL OR field IN ('merchant','amount','account')),
  op TEXT CHECK(op IS NULL OR op IN ('contains','equals','regex','gt','lt','startsWith','gte','lte','in','empty','notEmpty')),
  value TEXT CHECK(value IS NULL OR length(value) <= 500),
  category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  kind TEXT CHECK(kind IS NULL OR kind IN ('expense','income','transfer')),
  conditions_json TEXT,
  actions_json TEXT,
  match_mode TEXT NOT NULL DEFAULT 'all' CHECK(match_mode IN ('all','any')),
  stop_on_match INTEGER NOT NULL DEFAULT 1 CHECK(stop_on_match IN (0, 1)),
  priority INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK(conditions_json IS NOT NULL OR field IS NOT NULL),
  CHECK(actions_json IS NOT NULL OR category_id IS NOT NULL OR kind IS NOT NULL)
);

INSERT INTO rules_v2 (
  id, workspace_id, field, op, value, category_id, kind,
  conditions_json, actions_json, match_mode, stop_on_match, priority, enabled, created_at
)
SELECT
  id, workspace_id, field, op, value, category_id, kind,
  json_array(json_object('field', field, 'op', op, 'value', value)),
  CASE
    WHEN category_id IS NULL AND kind IS NULL THEN json_object()
    WHEN category_id IS NULL THEN json_object('setKind', kind)
    WHEN kind IS NULL THEN json_object('setCategory', category_id)
    ELSE json_object('setCategory', category_id, 'setKind', kind)
  END,
  'all', 1, 0, 1, created_at
FROM rules;

DROP TABLE rules;
ALTER TABLE rules_v2 RENAME TO rules;
CREATE INDEX idx_rules_workspace ON rules(workspace_id);
