/**
 * Machine codes the API's shared error path sends in `{ error, code }`. The client words each one
 * itself (CODE_MESSAGES in api.ts), so the server's English text never has to be shown.
 */
export const ERROR_CODES = [
  "bad_json",
  "bad_money",
  "locked",
  "sync-running",
  "db_busy",
  "disk_full",
  "db_corrupt",
  "db_unavailable",
  "weak_passphrase",
  "bad_passphrase",
  "invalid_backup",
  "backup_unavailable",
  "backup_failed",
  "restore_failed",
  "confirm_required",
  "backup_file_required",
  "backup_too_large",
  "docker_port_mapping",
  "postgres_not_configured",
  "migrations_pending",
  "schema_version_mismatch",
  "conflict_moved",
  "demo_read_only",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
