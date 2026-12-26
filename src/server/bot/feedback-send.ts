import "server-only";

import { isKeyLocked } from "../lib/encryption";
import { listAllWorkspaceIds } from "../lib/workspace-context";
import { israelDay, israelToday } from "../lib/date-utils";
import { getBotConfig, getHideAmounts } from "./config";
import { menuMarkup, splitMessage } from "./commands";

/** Right after a sync: tells the linked chat about new expenses, in context. Silent when locked or nothing new. */
export async function sendSpendFeedback(since: string): Promise<void> {
  const { chatId } = getBotConfig();
  const bot = globalThis.__pennyBot;
  const ws = (await listAllWorkspaceIds())[0];
  if (!bot || !chatId || ws === undefined || isKeyLocked()) return;
  const { spendFeedback } = await import("./feedback");
  const text = await spendFeedback(ws, since, israelToday(), getHideAmounts());
  if (!text) return;
  const parts = splitMessage(text);
  for (const [i, part] of parts.entries())
    await bot.api.sendMessage(
      chatId,
      part,
      i === parts.length - 1 ? { reply_markup: menuMarkup() } : undefined,
    );
}

/** After a scheduled sync: tells the user when a bank connection starts failing, stays down, or recovers. */
export async function sendSyncAlerts(
  results: {
    label: string;
    provider: string;
    ok: boolean;
    errorMessage?: string;
    credentialId: number;
    syncRunId?: number;
  }[],
): Promise<void> {
  const { chatId } = getBotConfig();
  const bot = globalThis.__pennyBot;
  if (!bot || !chatId || isKeyLocked()) return;
  const [{ getDb }, { syncAlert }, { parseSyncError }, he] = await Promise.all([
    import("../db"),
    import("@/lib/sync-alert"),
    import("@/lib/sync-errors"),
    import("@/i18n/messages/he.json"),
  ]);
  // The last finished run before this one; a run that never got created (credentials missing) compares with the latest.
  const prevStmt = getDb().prepare(
    "SELECT status FROM sync_runs WHERE credential_id = ? AND id < ? AND status != 'running' ORDER BY id DESC LIMIT 1",
  );
  // The failing streak: every failed run since the last successful one. Counted in days below, because
  // the scheduler retries a transient failure several times a day.
  const lastOkStmt = getDb().prepare(
    "SELECT id, completed_at AS at FROM sync_runs WHERE credential_id = ? AND status = 'completed' ORDER BY id DESC LIMIT 1",
  );
  const failedStmt = getDb().prepare(
    "SELECT id, started_at AS at FROM sync_runs WHERE credential_id = ? AND status = 'failed' AND id > ?",
  );
  // SQLite stores UTC as "YYYY-MM-DD HH:MM:SS".
  const day = (at: string) => israelDay(`${at.replace(" ", "T")}Z`);
  const today = israelToday();
  const errors = he.default.syncErrors as Record<string, string>;
  const text = syncAlert(
    results.map((r) => {
      const lastOk = lastOkStmt.get(r.credentialId) as
        { id: number; at: string | null } | undefined;
      const earlier = r.ok
        ? []
        : (failedStmt.all(r.credentialId, lastOk?.id ?? 0) as { id: number; at: string }[])
            .filter((f) => f.id !== r.syncRunId)
            .map((f) => day(f.at));
      return {
        label: r.label || r.provider,
        ok: r.ok,
        wasFailing:
          (
            prevStmt.get(r.credentialId, r.syncRunId ?? Number.MAX_SAFE_INTEGER) as
              { status: string } | undefined
          )?.status === "failed",
        reason: r.errorMessage
          ? errors[parseSyncError(r.errorMessage).key ?? "unknown"]
          : undefined,
        failedDays: new Set([...earlier, today]).size,
        failedEarlierToday: earlier.includes(today),
        lastOk: lastOk?.at ? day(lastOk.at) : null,
      };
    }),
  );
  if (text) await bot.api.sendMessage(chatId, text);
}
