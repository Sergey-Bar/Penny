import { logError } from "@/server/lib/log";
import { applyAutomaticGoalRules } from "@/server/db/queries/financial-control";
import { saveAccountBalances, saveBankSecurities } from "../db/queries/assets";
import { APP_LOCKED_MESSAGE, isKeyLocked } from "../lib/encryption";
import { redactError } from "../lib/redact";
import { syncStartDate } from "./window";
import "server-only";

import {
  getBankCredentials,
  getRequiresManualTwoFactor,
  listBankCredentials,
  updateCredentialField,
  type BankCredentialMeta,
} from "@/server/db/queries/bank-credentials";
import { getAppSettings, getWorkspaceSetting } from "@/server/db/queries/settings";
import { createSyncRun, completeSyncRun, failSyncRun } from "@/server/db/queries/sync-runs";
import {
  saveSyncTransactions,
  withoutKnownIdentifiers,
  getUncategorizedIdsByKind,
} from "@/server/db/queries/transactions";
import { applyMerchantRulesToSyncRun } from "@/server/db/queries/excluded-merchants";
import { applyRulesToSyncRun } from "@/server/db/queries/rules";
import { reconcileFlows } from "@/server/finance/pairing";
import { v3Database } from "@/server/v3/db";
import { categorizeLocally } from "./categorize-local";
import { categorizeWithAI } from "./ai-categorize";
import { hapoalimChannel, scheduledHapoalimChannel, usesHapoalimSms } from "./hapoalim-sms";
import { scrapeBankIsolated } from "@/server/scrapers/isolate";
import { connectOpenBanking } from "@/server/open-banking/client";
import { connectWise } from "@/server/wise/client";
import { connectFinancy } from "@/server/financy/sync";
import { connectMoneytor } from "@/server/moneytor/sync";
import { connectPayPal } from "@/server/paypal/sync";
import { connectIbkr } from "@/server/ibkr/sync";
import { connectCrypto } from "@/server/crypto/sync";
import { connectShavve } from "@/server/shavve/sync";
import { connectRiseUp } from "@/server/riseup/sync";
import { connectByop, isByopProvider } from "@/server/aggregators/byop";
import { scrapeOneZeroFirstTime, scrapeOneZeroWithToken } from "@/server/scrapers/one-zero";
import { createAIProvider } from "@/server/ai/factory";
import { ensureOllamaRunning } from "@/server/ai/ollama-manager";
import { toLocalISODate } from "@/server/lib/date-utils";
import { listAllWorkspaceIds } from "@/server/lib/workspace-context";
import { SyncBusyError, tryAcquireSync } from "@/server/sync/lock";
import { getWorkspace } from "@/server/db/queries/workspaces";
import { BANK_PROVIDERS, type BankProvider, type SyncKind } from "@/lib/types";
import { cancelOtpRequest, registerOtpRequest } from "@/server/sync/otp-bridge";
import {
  listWorkspacePensionConnections,
  syncWorkspacePensionsSequential,
} from "@/server/pension/sync";
import { markSyncEnd, markSyncHeartbeat, markSyncStart } from "@/server/sync/activity";
import type { ScrapeResult } from "@/server/scrapers/types";
import { SYNC_ERRORS } from "@/lib/sync-errors";
import { withDeadline } from "@/lib/sync-schedule";
import {
  classifyProviderError,
  recordProviderFailure,
  recordProviderSuccess,
} from "./provider-health";
import { getBackendMode } from "@/server/lib/backend-mode";
import { recordSyncMetric } from "@/server/observability/metrics";

export type SyncEventSender = (event: string, data: Record<string, unknown>) => void;

export interface ProviderResult {
  provider: BankProvider;
  credentialId: number;
  label: string;
  ok: boolean;
  added: number;
  updated: number;
  errorMessage?: string;
  /** A successful sync with a non-fatal note for the user. */
  warning?: string;
  errorCode?: string;
  syncRunId?: number;
  postProcessJobId?: number;
  /** Failed for a reason that usually clears on its own (network, a slow site); the scheduler retries these. */
  retryable?: boolean;
}

/**
 * The longest one connection may take. The scrapers time out single pages, not a whole run, and one
 * that hangs would hold the sync lock and every connection queued behind it. When the deadline hits,
 * the run is aborted: an isolated worker and its Chromium tree are killed, and an in-process
 * scraper is asked to close its browser.
 */
const PROVIDER_DEADLINE_MS = 10 * 60_000;

declare global {
  var __pennyScrapesInFlight: Set<number> | undefined;
}
/** Credential ids whose scrape has not settled yet, including ones abandoned at the deadline. */
const inFlight = (globalThis.__pennyScrapesInFlight ??= new Set<number>());

export interface WorkspaceSummary {
  workspaceId: number;
  workspaceName: string;
  providers: ProviderResult[];
  added: number;
  updated: number;
  categorized: number;
  aiWarning: string | null;
  /** Post-process jobs the manual route should execute inline, one per credential. */
  postProcessJobs: { syncRunId: number; jobId: number }[];
}

export type PostProcessMode = "inline" | "enqueue" | "shadow" | "manual";

export { friendlyAIError } from "./ai-categorize";

function supportsProgrammaticTwoFactor(provider: BankProvider): boolean {
  return Boolean(BANK_PROVIDERS.find((b) => b.id === provider)?.supportsProgrammaticTwoFactor);
}

interface RunScrapeArgs {
  scheduled?: boolean;
  interactiveRequest?: Request;
  workspaceId: number;
  workspaceName: string;
  credentialId: number;
  provider: BankProvider;
  credentials: Record<string, string>;
  startDate: Date;
  syncRunId: number;
  manualTwoFactor: boolean;
  send: SyncEventSender;
  signal?: AbortSignal;
}

export async function runScrapeForProvider(args: RunScrapeArgs): Promise<ScrapeResult> {
  const {
    workspaceId,
    workspaceName,
    credentialId,
    provider,
    credentials,
    startDate,
    syncRunId,
    manualTwoFactor,
    send,
    signal,
  } = args;

  if (supportsProgrammaticTwoFactor(provider)) {
    const existingToken = credentials.otpLongTermToken;
    if (existingToken) {
      return scrapeOneZeroWithToken({
        email: credentials.email,
        password: credentials.password,
        otpLongTermToken: existingToken,
        startDate,
      });
    }

    if (!credentials.email || !credentials.password) {
      return {
        success: false,
        accounts: [],
        errorMessage: "Email and password are required for One Zero.",
      };
    }
    if (!credentials.phoneNumber) {
      return {
        success: false,
        accounts: [],
        errorMessage: "Phone number is required to receive the One Zero 2FA code.",
      };
    }

    const bridge = registerOtpRequest(syncRunId, workspaceId, provider);

    const result = await scrapeOneZeroFirstTime({
      email: credentials.email,
      password: credentials.password,
      phoneNumber: credentials.phoneNumber,
      startDate,
      awaitOtp: async () => {
        send("provider-2fa-needed", {
          workspaceId,
          workspaceName,
          provider,
          syncRunId,
        });
        return bridge.wait();
      },
      onOtpSubmitted: () => {
        send("provider-2fa-submitted", {
          workspaceId,
          workspaceName,
          provider,
          syncRunId,
        });
      },
    });

    if (result.otpLongTermToken) {
      updateCredentialField(workspaceId, credentialId, "otpLongTermToken", result.otpLongTermToken);
    }

    return result;
  }

  // Open banking is an API, not a browser session: no 2FA popup, no retries.
  if (provider === "openBanking") {
    return connectOpenBanking(credentials, startDate);
  }
  if (provider === "wise") {
    return connectWise(credentials, startDate);
  }
  if (provider === "financy") {
    return connectFinancy(workspaceId, credentials, startDate);
  }
  if (provider === "moneytor") {
    return connectMoneytor(workspaceId, credentials, startDate);
  }
  if (provider === "paypal") {
    return connectPayPal(workspaceId, credentials, startDate);
  }
  if (provider === "ibkr") {
    return connectIbkr(workspaceId, credentials, startDate);
  }
  if (provider === "crypto") {
    return connectCrypto(workspaceId, credentials, startDate);
  }
  if (provider === "shavve") {
    return connectShavve(workspaceId, credentials, startDate);
  }
  if (provider === "riseup") {
    return connectRiseUp(workspaceId, credentials, startDate);
  }
  if (isByopProvider(provider)) {
    return connectByop(provider, credentials, startDate);
  }

  if (usesHapoalimSms(provider, manualTwoFactor)) {
    const scheduled = args.scheduled
      ? scheduledHapoalimChannel(workspaceId, credentialId, credentials)
      : undefined;
    const channel = args.scheduled
      ? scheduled
      : hapoalimChannel(args.interactiveRequest, workspaceId, {
          id: credentialId,
          credentials,
        });
    if (!channel)
      return {
        success: false,
        accounts: [],
        retryable: false,
        errorMessage: "Start verification in Penny.",
      };
    const outcome = await scrapeBankIsolated({
      workspaceId,
      provider,
      credentials,
      startDate,
      manualTwoFactor,
      hapoalimSms: channel,
    });
    const state = scheduled?.finish();
    if (state === "challenge" || state === "revoked")
      return {
        success: false,
        accounts: [],
        retryable: false,
        errorMessage:
          state === "challenge" ? SYNC_ERRORS.hapoalimManualRequired : "Device permission changed.",
      };
    return outcome;
  }

  if (manualTwoFactor) {
    send("provider-2fa-manual", {
      workspaceId,
      workspaceName,
      provider,
    });
  }

  return scrapeBankIsolated({
    workspaceId,
    provider,
    credentials,
    startDate,
    manualTwoFactor,
    workspaceShowBrowser: getWorkspaceSetting(workspaceId, "scraper_show_browser") === "true",
    signal,
  });
}

/**
 * Saves a successful scrape (or an imported statement shaped like one) under a sync run:
 * transactions, bank balances and securities, then rules and transfer pairing (inline, or
 * queued in durable mode), and closes the run.
 */
export async function storeScrapeResult(
  workspaceId: number,
  provider: BankProvider,
  credentialId: number,
  syncRunId: number,
  result: ScrapeResult,
  startDate: Date,
  options: {
    mode?: PostProcessMode;
    /** A statement file covers only completed rows, so it must not prune the sync's pending ones. */
    prunePending?: boolean;
  } = {},
): Promise<{ added: number; updated: number; postProcessJobId: number | null }> {
  const mode = options.mode ?? "inline";
  const allTransactions = result.accounts.flatMap((account) =>
    account.transactions.map((txn) => ({
      accountNumber: account.accountNumber,
      ...txn,
      installmentNumber: txn.installments?.number,
      installmentTotal: txn.installments?.total,
    })),
  );
  // Wise rows can arrive from both the activity feed and a statement file; keep the first one stored.
  const rows =
    provider === "wise"
      ? withoutKnownIdentifiers(workspaceId, credentialId, provider, allTransactions)
      : allTransactions;

  const durable = mode !== "inline";
  const shadow = mode === "shadow";
  const saved = await saveSyncTransactions(
    workspaceId,
    rows,
    provider,
    credentialId,
    syncRunId,
    options.prunePending === false
      ? []
      : // An account read without its transactions is no evidence that its pending rows are gone.
        result.accounts.filter((a) => !a.balanceOnly).map((a) => a.accountNumber),
    {
      enabled: durable,
      shadow,
      manualOwner: mode === "manual" ? `manual:${syncRunId}` : null,
    },
  );
  const { added, updated } = saved;
  // Bank balances feed cash, the emergency fund and net worth without typing them in.
  if (BANK_PROVIDERS.find((b) => b.id === provider)?.kind === "bank") {
    saveAccountBalances(workspaceId, provider, result.accounts, toLocalISODate(startDate));
  }
  if (result.securities) {
    saveBankSecurities(workspaceId, provider, result.securities, {
      credentialId,
      accountNumbers: result.securitiesAccounts,
    });
  }
  // Off and shadow still run the safe inline steps; the durable path runs them in the job.
  if (!durable || shadow) {
    applyMerchantRulesToSyncRun(workspaceId, syncRunId);
    applyRulesToSyncRun(workspaceId, syncRunId);
    // Link transfers, refunds and loan repayments before any report reads the new rows.
    const pg = v3Database();
    if (pg) await reconcileFlows(pg, workspaceId);
  }
  completeSyncRun(syncRunId, added, updated, saved.postProcessJobId ? "pending" : "completed");
  return { added, updated, postProcessJobId: saved.postProcessJobId };
}

async function syncOneCredential(
  workspaceId: number,
  workspaceName: string,
  meta: BankCredentialMeta,
  credentials: Record<string, string>,
  startDate: Date,
  send: SyncEventSender,
  mode: PostProcessMode = "inline",
  interactiveRequest?: Request,
  scheduled = false,
): Promise<ProviderResult> {
  const provider = meta.provider as BankProvider;
  // A scrape abandoned at the deadline may still hold a login; a second one to the same bank can lock the account.
  if (inFlight.has(meta.id)) {
    await recordProviderFailure(workspaceId, meta.id, "timeout");
    return {
      provider,
      credentialId: meta.id,
      label: meta.label,
      ok: false,
      added: 0,
      updated: 0,
      errorMessage: SYNC_ERRORS.timeout,
      errorCode: "timeout",
      retryable: true,
    };
  }
  const syncRunId = createSyncRun(workspaceId, provider, meta.id, toLocalISODate(startDate));
  let savingHapoalim = false;
  // Anything that throws after the run exists still closes it as failed, so it never stays "running" and
  // the next run can tell this connection was already failing.
  try {
    const manualTwoFactor = getRequiresManualTwoFactor(workspaceId, meta.id);

    let result: ScrapeResult;
    const abort = new AbortController();
    try {
      inFlight.add(meta.id);
      const scrape = runScrapeForProvider({
        interactiveRequest,
        scheduled,
        workspaceId,
        workspaceName,
        credentialId: meta.id,
        provider,
        credentials,
        startDate,
        syncRunId,
        manualTwoFactor,
        send,
        signal: abort.signal,
      }).finally(() => inFlight.delete(meta.id));
      result = await withDeadline(
        scrape,
        PROVIDER_DEADLINE_MS,
        () => {
          abort.abort();
          return {
            success: false,
            accounts: [],
            errorMessage: SYNC_ERRORS.timeout,
            retryable: true,
          };
        },
        () => abort.abort(),
      );
    } finally {
      cancelOtpRequest(syncRunId, "Scrape completed");
    }

    if (!result.success) {
      const message = result.errorMessage ?? "Scraping failed";
      failSyncRun(syncRunId, message);
      const errorCode = classifyProviderError(message);
      await recordProviderFailure(workspaceId, meta.id, errorCode);
      recordSyncMetric("failed");
      return {
        provider,
        credentialId: meta.id,
        label: meta.label,
        ok: false,
        added: 0,
        updated: 0,
        errorMessage: message,
        errorCode,
        syncRunId,
        retryable: result.retryable,
      };
    }

    savingHapoalim = usesHapoalimSms(provider, manualTwoFactor);
    const saved = await storeScrapeResult(
      workspaceId,
      provider,
      meta.id,
      syncRunId,
      result,
      startDate,
      {
        mode,
      },
    );
    const { added, updated } = saved;
    await recordProviderSuccess(workspaceId, meta.id);
    recordSyncMetric("completed");

    return {
      provider,
      credentialId: meta.id,
      label: meta.label,
      ok: true,
      added,
      updated,
      warning: result.warning,
      syncRunId,
      postProcessJobId: saved.postProcessJobId ?? undefined,
    };
  } catch (err) {
    const message = savingHapoalim
      ? SYNC_ERRORS.hapoalimSave
      : err instanceof Error
        ? redactError(err)
        : "Unknown scrape error";
    failSyncRun(syncRunId, message);
    const errorCode = classifyProviderError(message);
    await recordProviderFailure(workspaceId, meta.id, errorCode);
    recordSyncMetric("failed");
    return {
      provider,
      credentialId: meta.id,
      label: meta.label,
      ok: false,
      added: 0,
      updated: 0,
      errorMessage: message,
      errorCode,
      syncRunId,
    };
  }
}

export async function syncWorkspace(
  workspaceId: number,
  filterCredentialId: number | undefined,
  send: SyncEventSender,
  interactive = true,
  options: { mode?: PostProcessMode; interactiveRequest?: Request } = {},
): Promise<WorkspaceSummary> {
  const mode = options.mode ?? "inline";
  const workspace = getWorkspace(workspaceId);
  const workspaceName = workspace?.name ?? `Workspace ${workspaceId}`;

  const allCreds = listBankCredentials(workspaceId);
  const credsToSync: BankCredentialMeta[] = filterCredentialId
    ? allCreds.filter((c) => c.id === filterCredentialId)
    : allCreds;
  const pensionConns =
    filterCredentialId == null ? await listWorkspacePensionConnections(workspaceId) : [];

  if (credsToSync.length === 0 && pensionConns.length === 0) {
    send("plan", {
      workspaceId,
      workspaceName,
      providers: [],
      total: 0,
    });
    return {
      workspaceId,
      workspaceName,
      providers: [],
      added: 0,
      updated: 0,
      categorized: 0,
      aiWarning: null,
      postProcessJobs: [],
    };
  }

  const settings = getAppSettings(workspaceId);
  const startDate = syncStartDate(settings.monthsToSync);

  send("plan", {
    workspaceId,
    workspaceName,
    providers: [...credsToSync.map((c) => c.provider), ...pensionConns.map((c) => c.fundId)],
    total: credsToSync.length + pensionConns.length,
  });

  const results: ProviderResult[] = [];

  const bankGroups = new Map<string, Array<{ meta: BankCredentialMeta; index: number }>>();
  credsToSync.forEach((meta, index) => {
    const list = bankGroups.get(meta.provider);
    if (list) list.push({ meta, index });
    else bankGroups.set(meta.provider, [{ meta, index }]);
  });

  const runBankGroup = async (group: Array<{ meta: BankCredentialMeta; index: number }>) => {
    for (const { meta, index: i } of group) {
      const provider = meta.provider as BankProvider;

      send("provider-start", {
        workspaceId,
        workspaceName,
        provider,
        credentialId: meta.id,
        label: meta.label,
        index: i,
        total: credsToSync.length,
      });
      markSyncHeartbeat();

      const locked = isKeyLocked();
      let credentials: Record<string, string> | null = null;
      try {
        credentials = locked ? null : getBankCredentials(workspaceId, meta.id);
      } catch (err) {
        logError("sync/credentials", err);
      }
      if (
        credentials &&
        !interactive &&
        ((supportsProgrammaticTwoFactor(provider) && !credentials.otpLongTermToken) ||
          (getRequiresManualTwoFactor(workspaceId, meta.id) &&
            !(
              usesHapoalimSms(provider, true) &&
              credentials.otpLongTermToken &&
              credentials.hapoalimDeviceTokenGrant?.startsWith("scheduled:")
            )))
      )
        continue;
      if (!credentials) {
        send("provider-done", {
          workspaceId,
          workspaceName,
          provider,
          credentialId: meta.id,
          label: meta.label,
          ok: false,
          added: 0,
          updated: 0,
          errorMessage: locked ? APP_LOCKED_MESSAGE : `No credentials configured for ${meta.label}`,
        });
        results.push({
          provider,
          credentialId: meta.id,
          label: meta.label,
          ok: false,
          added: 0,
          updated: 0,
          errorMessage: locked ? APP_LOCKED_MESSAGE : "No credentials",
        });
        continue;
      }

      try {
        const result = await syncOneCredential(
          workspaceId,
          workspaceName,
          meta,
          credentials,
          startDate,
          send,
          mode,
          interactive ? options.interactiveRequest : undefined,
          !interactive,
        );
        results.push(result);
        send("provider-done", {
          workspaceId,
          workspaceName,
          provider,
          credentialId: meta.id,
          label: meta.label,
          ok: result.ok,
          added: result.added,
          updated: result.updated,
          errorMessage: result.errorMessage,
          warning: result.warning,
        });
      } catch (err) {
        const message = err instanceof Error ? redactError(err) : "Unknown scrape error";
        results.push({
          provider,
          credentialId: meta.id,
          label: meta.label,
          ok: false,
          added: 0,
          updated: 0,
          errorMessage: message,
        });
        send("provider-done", {
          workspaceId,
          workspaceName,
          provider,
          credentialId: meta.id,
          label: meta.label,
          ok: false,
          added: 0,
          updated: 0,
          errorMessage: message,
        });
      }
    }
  };

  const pensionTask =
    filterCredentialId == null && pensionConns.length > 0 && !isKeyLocked()
      ? syncWorkspacePensionsSequential(workspaceId, {
          onStart: (conn) => {
            markSyncHeartbeat();
            send("provider-start", {
              workspaceId,
              workspaceName,
              provider: conn.fundId,
              label: conn.label ?? conn.fundId,
              kind: "pension",
            });
          },
          onDone: (conn, res) => {
            markSyncHeartbeat();
            send("provider-done", {
              workspaceId,
              workspaceName,
              provider: conn.fundId,
              label: conn.label ?? conn.fundId,
              kind: "pension",
              ok: res.ok,
              added: 0,
              updated: 0,
              errorMessage: res.errorMessage,
            });
          },
        })
      : Promise.resolve();

  await Promise.all([...[...bankGroups.values()].map(runBankGroup), pensionTask]);

  const totalAdded = results.reduce((s, r) => s + r.added, 0);
  const totalUpdated = results.reduce((s, r) => s + r.updated, 0);
  const postProcessJobs = results
    .filter(
      (r): r is ProviderResult & { syncRunId: number; postProcessJobId: number } =>
        r.syncRunId != null && r.postProcessJobId != null,
    )
    .map((r) => ({ syncRunId: r.syncRunId, jobId: r.postProcessJobId }));

  // Durable modes run the deterministic passes in the job; the manual SSE route executes it inline.
  if (mode === "enqueue" || mode === "manual") {
    return {
      workspaceId,
      workspaceName,
      providers: results,
      added: totalAdded,
      updated: totalUpdated,
      categorized: 0,
      aiWarning: null,
      postProcessJobs,
    };
  }

  let aiWarning: string | null = null;
  // Memory and the merchant dictionary first, with or without AI.
  let categorized = categorizeLocally(workspaceId);

  // A key that won't decrypt (say, after restoring someone else's backup) skips categorizing, not the whole sync.
  let aiProvider: ReturnType<typeof createAIProvider> = null;
  try {
    aiProvider = createAIProvider();
  } catch (err) {
    logError("sync/ai-provider", err);
  }
  // Without AI, warn only when memory and the dictionary left something uncategorized.
  if (
    !aiProvider &&
    (getUncategorizedIdsByKind(workspaceId, "expense").length > 0 ||
      getUncategorizedIdsByKind(workspaceId, "income").length > 0)
  ) {
    aiWarning = "AI provider not connected — new transactions weren't auto-categorized.";
  }
  if (aiProvider) {
    if (settings.aiProvider === "ollama") {
      send("stage", {
        workspaceId,
        workspaceName,
        stage: "ollama-start",
      });
      const ollamaResult = await ensureOllamaRunning(settings.ollamaUrl);
      if (!ollamaResult.ok) {
        aiWarning = ollamaResult.error ?? "Ollama is not reachable";
        logError("sync/ollama", new Error(aiWarning));
      }
    }

    if (!aiWarning) {
      send("stage", {
        workspaceId,
        workspaceName,
        stage: "categorizing",
      });

      const ai = await categorizeWithAI(workspaceId, 8, aiProvider);
      categorized += ai.categorized;
      aiWarning = ai.warning;
    }
  }

  if (v3Database()) await applyAutomaticGoalRules(workspaceId);
  return {
    workspaceId,
    workspaceName,
    providers: results,
    added: totalAdded,
    updated: totalUpdated,
    categorized,
    aiWarning,
    postProcessJobs,
  };
}

const NOOP_SEND: SyncEventSender = () => {};

export async function runAllWorkspaces(
  filterCredentialId?: number,
  onEvent?: SyncEventSender,
  kind: SyncKind = "manual",
  /** The caller already holds the sync lock (the SSE route does, so it can answer 409 itself). */
  options: { lockHeld?: boolean; mode?: PostProcessMode | "auto" } = {},
): Promise<WorkspaceSummary[]> {
  const release = options.lockHeld ? null : await tryAcquireSync(kind);
  if (!options.lockHeld && !release) throw new SyncBusyError();
  const send = onEvent ?? NOOP_SEND;
  const since = new Date().toISOString().slice(0, 19).replace("T", " ");
  try {
    markSyncStart(kind);
    const workspaceIds = await listAllWorkspaceIds();
    const summaries: WorkspaceSummary[] = [];
    for (const workspaceId of workspaceIds) {
      const workspaceMode: PostProcessMode =
        options.mode === "auto"
          ? getBackendMode(workspaceId) === "on"
            ? "manual"
            : getBackendMode(workspaceId) === "shadow"
              ? "shadow"
              : "inline"
          : (options.mode ?? "inline");
      const summary = await syncWorkspace(
        workspaceId,
        filterCredentialId,
        send,
        kind !== "scheduled",
        { mode: workspaceMode },
      );
      summaries.push(summary);
    }
    // Telegram feedback must never fail or slow the sync itself.
    void import("../bot/feedback-send")
      .then(async (m) => {
        await m.sendSpendFeedback(since);
        // A manual sync shows its errors on screen; a scheduled one has nobody watching.
        if (kind === "scheduled") await m.sendSyncAlerts(summaries.flatMap((w) => w.providers));
      })
      .catch((err) => logError("bot/spend-feedback", err));
    return summaries;
  } finally {
    try {
      markSyncEnd();
    } finally {
      await release?.();
    }
  }
}
