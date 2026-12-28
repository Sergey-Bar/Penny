import "server-only";

import {
  clearAllSyncLogsData,
  completePensionSyncLog,
  createPensionSyncLog,
  deletePensionConnectionData,
  getPensionConnectionForSync,
  getPensionCredentialsData,
  getPensionSessionData,
  listAllSyncLogsData,
  listPensionConnectionsForSync,
  listPensionConnectionSummaries,
  markPensionSyncLogOtp,
  markPensionSyncLogProgress,
  recordPensionSyncFailure,
  replacePensionAssetsData,
  savePensionConnectionData,
  savePensionSessionData,
  type PensionConnectionSyncRecord,
  type SqlClient,
} from "@penny/db";
import { requireV3Database, v3Database } from "@/server/v3/db";
import { encrypt, decrypt } from "@/server/lib/encryption";
import { redact, redactError, redactKnownSecrets } from "@/server/lib/redact";
import { registerOtpRequest } from "@/server/sync/otp-bridge";
import { withDeadline } from "@/lib/sync-schedule";
import { SYNC_ERRORS } from "@/lib/sync-errors";
import { savingsType, type PensionCredentials, type PensionFund } from "@/lib/pension";
import { scrapePensionIsolated } from "./isolate";
import type { ScrapedAccount, ScrapeOutcome } from "./parsers";

export type PensionState = {
  state: "idle" | "running" | "otp" | "done" | "error";
  message?: string;
};

// The map holds live progress; completed and failed states are also recoverable from
// pension_sync_logs so a restart keeps the last result instead of showing "idle".
const status = new Map<number, PensionState>();
const pensionStatusFromLog = (
  statusValue: string | null,
  message: string | null,
  accountsCount: number | null,
): PensionState | null => {
  if (!statusValue) return null;
  if (statusValue === "done")
    return {
      state: "done",
      message: accountsCount != null ? String(accountsCount) : undefined,
    };
  if (statusValue === "error") return { state: "error", message: message ?? undefined };
  if (statusValue === "running" || statusValue === "otp")
    return { state: "error", message: "Sync was interrupted before finishing." };
  return null;
};

/** OTP bridge keys are sync-run ids; pension syncs use the negative connection id so they never collide. */
export const otpKey = (connectionId: number) => -connectionId;

/** Same budget as a bank sync in the orchestrator. */
const DEADLINE_MS = 10 * 60_000;

export async function savePensionConnection(
  workspaceId: number,
  fundId: PensionFund,
  credentials: PensionCredentials,
  options: { id?: number; label?: string } = {},
): Promise<{ id: number }> {
  const e = encrypt(JSON.stringify(credentials));
  const label = (options.label ?? "").trim();
  return savePensionConnectionData(requireV3Database(), String(workspaceId), {
    id: options.id,
    fundId,
    label,
    encrypted: e.encrypted,
    iv: e.iv,
    authTag: e.authTag,
  });
}

export async function listPensionConnections(workspaceId: number) {
  const rows = await listPensionConnectionSummaries(requireV3Database(), String(workspaceId));
  return rows.map((c) => {
    const live = status.get(c.id);
    const persisted = pensionStatusFromLog(c.logStatus, c.logMessage, c.logAccountsCount);
    return {
      id: c.id,
      fundId: c.fundId as PensionFund,
      label: c.label,
      lastSyncAt: c.lastSyncAt,
      lastError: c.lastError,
      ...(live ?? persisted ?? { state: "idle" as const }),
    };
  });
}

export async function getPensionCredentials(
  workspaceId: number,
  id: number,
): Promise<{
  id: number;
  fundId: PensionFund;
  label: string;
  credentials: PensionCredentials;
} | null> {
  const row = await getPensionCredentialsData(requireV3Database(), String(workspaceId), id);
  if (!row) return null;
  const credentials = JSON.parse(
    decrypt({ encrypted: row.encrypted, iv: row.iv, authTag: row.authTag }),
  ) as PensionCredentials;
  return { id: row.id, fundId: row.fundId as PensionFund, label: row.label, credentials };
}

export async function deletePensionConnection(
  workspaceId: number,
  id: number,
  options: { deleteAssets?: boolean } = {},
): Promise<void> {
  await deletePensionConnectionData(requireV3Database(), String(workspaceId), id, options);
  status.delete(id);
}

/** Starts a sync in the background; progress and the OTP prompt are read through listPensionConnections(). */
export async function startPensionSync(workspaceId: number, id: number): Promise<boolean> {
  const db = requireV3Database();
  const workspace = String(workspaceId);
  const row = await getPensionConnectionForSync(db, workspace, id);
  const now = status.get(id)?.state;
  if (!row || now === "running" || now === "otp") return false;
  status.set(id, { state: "running" });
  const logId = await createPensionSyncLog(db, workspace, id, row.fundId);
  void run(db, workspaceId, row, logId).catch((err) =>
    fail(db, workspaceId, id, redactError(err), [], logId),
  );
  return true;
}

/** Records a failed sync. The assets keep their last good values. */
async function fail(
  db: SqlClient,
  workspaceId: number,
  id: number,
  message: string,
  secrets: string[] = [],
  logId?: number,
): Promise<void> {
  const safe = redactKnownSecrets(redact(message), secrets);
  console.error(`[pension] connection ${id} failed: ${safe}`);
  try {
    await recordPensionSyncFailure(db, String(workspaceId), id, logId ?? null, safe);
  } catch {
    // A failed write must still leave the connection in an error state, not stuck running.
  } finally {
    status.set(id, { state: "error", message: safe });
  }
}

export interface SyncLogEntry {
  id: string;
  kind: "bank" | "investment";
  provider: string;
  status: string;
  message: string | null;
  count: number | null;
  startedAt: string;
  completedAt: string | null;
}

/** Recent bank and investment-house sync runs for this workspace, newest first. */
export async function listAllSyncLogs(workspaceId: number, limit = 60): Promise<SyncLogEntry[]> {
  return listAllSyncLogsData(requireV3Database(), String(workspaceId), limit);
}

/** Clears all recorded sync/activity logs for this workspace without breaking transaction foreign keys. */
export async function clearAllSyncLogs(workspaceId: number): Promise<number> {
  return clearAllSyncLogsData(requireV3Database(), String(workspaceId));
}

async function run(
  db: SqlClient,
  workspaceId: number,
  row: PensionConnectionSyncRecord,
  logId: number,
) {
  const workspace = String(workspaceId);
  const credentials = JSON.parse(
    decrypt({ encrypted: row.encrypted, iv: row.iv, authTag: row.authTag }),
  ) as PensionCredentials;
  const secrets = Object.values(credentials).filter((v): v is string => Boolean(v));
  let progressWrites: Promise<void> = Promise.resolve();
  const enqueueWrite = (write: () => Promise<void>) => {
    progressWrites = progressWrites.then(write).catch(() => undefined);
    return progressWrites;
  };
  // Cookies stay encrypted in our DB instead of the library's default plain JSON file.
  const session = {
    async load() {
      const r = await getPensionSessionData(db, workspace, row.id);
      if (!r || !r.encrypted || !r.iv || !r.authTag) return null;
      return JSON.parse(
        decrypt({ encrypted: r.encrypted, iv: r.iv, authTag: r.authTag }),
      ) as unknown[];
    },
    async save(_connectionId: string, cookies: unknown[]) {
      const e = encrypt(JSON.stringify(cookies));
      await savePensionSessionData(db, workspace, row.id, e.encrypted, e.iv, e.authTag);
    },
  };
  let outcome: ScrapeOutcome;
  try {
    outcome = await withDeadline(
      scrapePensionIsolated(
        { fundId: row.fundId as PensionFund, credentials, connectionId: String(row.id) },
        {
          session,
          timeoutMs: DEADLINE_MS,
          onProgress: (message: string) => {
            status.set(row.id, { state: "running", message });
            void enqueueWrite(() => markPensionSyncLogProgress(db, workspace, logId, message));
          },
          onOtpNeeded: () => {
            status.set(row.id, { state: "otp" });
            const request = registerOtpRequest(
              otpKey(row.id),
              workspaceId,
              row.fundId as PensionFund,
            );
            const waiting = request.wait();
            const persisted = enqueueWrite(() => markPensionSyncLogOtp(db, workspace, logId));
            return persisted
              .then(() => waiting)
              .finally(() => status.set(row.id, { state: "running" }));
          },
        },
      ),
      DEADLINE_MS,
      () => ({ success: false, accounts: [], errorMessage: SYNC_ERRORS.timeout }),
    );
  } catch (err) {
    await progressWrites;
    return fail(
      db,
      workspaceId,
      row.id,
      `${SYNC_ERRORS.pensionUnexpected} (${redactError(err)})`,
      secrets,
      logId,
    );
  }
  await progressWrites;
  if (!outcome.success)
    return fail(
      db,
      workspaceId,
      row.id,
      outcome.errorMessage ?? outcome.errorType ?? "Sync failed",
      secrets,
      logId,
    );
  // A "successful" scrape with nothing in it would wipe every product; treat it as a failure.
  if (!outcome.accounts.some((a) => a.balance != null))
    return fail(db, workspaceId, row.id, SYNC_ERRORS.pensionNoData, secrets, logId);

  await replacePensionAssetsData(db, workspace, row.id, accountsWithAssetTypes(outcome.accounts));
  await completePensionSyncLog(db, workspace, logId, outcome.accounts.length);
  status.set(row.id, { state: "done", message: String(outcome.accounts.length) });
}

export async function listWorkspacePensionConnections(
  workspaceId: number,
): Promise<Array<{ id: number; fundId: PensionFund; label: string | null }>> {
  const db = v3Database();
  if (!db) return [];
  const rows = await listPensionConnectionsForSync(db, String(workspaceId));
  return rows.map((r) => ({ id: r.id, fundId: r.fundId as PensionFund, label: null }));
}

/**
 * Syncs all investment-house / pension connections for a workspace: distinct houses run in
 * parallel while multiple connections of the same house run strictly sequentially so SMS codes
 * never collide.
 */
export async function syncWorkspacePensionsSequential(
  workspaceId: number,
  callbacks?: {
    onStart?: (conn: { id: number; fundId: PensionFund; label: string | null }) => void;
    onDone?: (
      conn: { id: number; fundId: PensionFund; label: string | null },
      result: { ok: boolean; errorMessage?: string },
    ) => void;
  },
): Promise<void> {
  const db = requireV3Database();
  const workspace = String(workspaceId);
  const rows = await listPensionConnectionsForSync(db, workspace);

  const groups = new Map<PensionFund, PensionConnectionSyncRecord[]>();
  for (const row of rows) {
    const fund = row.fundId as PensionFund;
    const list = groups.get(fund);
    if (list) list.push(row);
    else groups.set(fund, [row]);
  }

  await Promise.all(
    [...groups.values()].map(async (groupRows) => {
      for (const row of groupRows) {
        const conn = { id: row.id, fundId: row.fundId as PensionFund, label: null };
        const current = status.get(row.id)?.state;
        if (current === "running" || current === "otp") {
          while (status.get(row.id)?.state === "running" || status.get(row.id)?.state === "otp") {
            await new Promise((r) => setTimeout(r, 500));
          }
          continue;
        }

        callbacks?.onStart?.(conn);
        status.set(row.id, { state: "running" });
        const logId = await createPensionSyncLog(db, workspace, row.id, row.fundId);
        try {
          await run(db, workspaceId, row, logId);
          const st = status.get(row.id);
          if (st?.state === "error") {
            callbacks?.onDone?.(conn, { ok: false, errorMessage: st.message });
          } else {
            callbacks?.onDone?.(conn, { ok: true });
          }
        } catch (err) {
          const msg = redactError(err);
          await fail(db, workspaceId, row.id, msg, [], logId);
          callbacks?.onDone?.(conn, { ok: false, errorMessage: msg });
        }
      }
    }),
  );
}

function accountsWithAssetTypes(accounts: ScrapedAccount[]) {
  return accounts.map((a) => ({
    ...a,
    assetType: a.assetType ?? savingsType(a.label ?? a.accountNumber),
  }));
}

/**
 * Makes this connection's assets match one complete scrape, in one transaction: each product is
 * upserted by the key in its note, and products the provider no longer shows are dropped. A dropped
 * asset with value history is zeroed instead, so its snapshots (which cascade on delete) survive.
 * Call it only with a successful scrape; a failed one must leave the assets alone.
 */
export async function replacePensionAssets(
  workspaceId: number,
  connectionId: number,
  accounts: ScrapedAccount[],
  _options: { snapshotDate?: string; fxRates?: Record<string, number> } = {},
): Promise<void> {
  await replacePensionAssetsData(
    requireV3Database(),
    String(workspaceId),
    connectionId,
    accountsWithAssetTypes(accounts),
  );
}
