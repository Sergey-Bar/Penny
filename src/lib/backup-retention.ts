export const DEFAULT_BACKUP_KEEP = 7;
export const DEFAULT_BACKUP_MAX_AGE_DAYS = 30;

/** Retention settings shared by the scheduled PostgreSQL backup job and manual v3 backups. */
export function backupRetentionFromEnv(env: Record<string, string | undefined> = process.env): {
  keepLatest: number;
  maxAgeDays: number;
} {
  const keep = Number(env.PENNY_BACKUP_KEEP);
  const maxAge = Number(env.PENNY_BACKUP_MAX_AGE_DAYS);
  return {
    keepLatest: Number.isFinite(keep) && keep > 0 ? Math.floor(keep) : DEFAULT_BACKUP_KEEP,
    maxAgeDays: Number.isFinite(maxAge) && maxAge > 0 ? maxAge : DEFAULT_BACKUP_MAX_AGE_DAYS,
  };
}
