// Sync helpers: durable runtime locks, provider health, source freshness, captured email charges
// and post-processing support. Every workspace-owned query uses parameterized SQL under RLS; the
// global runtime_locks lease table stays outside workspace isolation by design.

import { randomUUID } from "node:crypto";
import { normalizeMerchant } from "@penny/core/merchant-normalize";
import { DomainError, withWorkspace, type SqlClient } from "../client";

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

// ---------------------------------------------------------------------------
// Runtime locks (durable leases in PostgreSQL; not session advisory locks, so TTL, takeover and
// heartbeat semantics match the previous SQLite runtime_locks implementation).
// ---------------------------------------------------------------------------

export async function acquireRuntimeLock(
  client: SqlClient,
  name: string,
  owner: string,
  ttlSeconds: number,
  meta?: Record<string, unknown>,
): Promise<boolean> {
  const row = await client.get<{ owner: string }>(
    `INSERT INTO runtime_locks (name, owner, acquired_at, heartbeat_at, expires_at, meta_json)
     VALUES ($1, $2, now(), now(), now() + make_interval(secs => $3::double precision), $4::jsonb)
     ON CONFLICT (name) DO UPDATE SET
       owner = EXCLUDED.owner,
       acquired_at = EXCLUDED.acquired_at,
       heartbeat_at = EXCLUDED.heartbeat_at,
       expires_at = EXCLUDED.expires_at,
       meta_json = EXCLUDED.meta_json
     WHERE runtime_locks.expires_at < now() OR runtime_locks.owner = EXCLUDED.owner
     RETURNING owner`,
    [name, owner, ttlSeconds, meta ? JSON.stringify(meta) : null],
  );
  return row?.owner === owner;
}

export async function heartbeatRuntimeLock(
  client: SqlClient,
  name: string,
  owner: string,
  ttlSeconds: number,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE runtime_locks
        SET heartbeat_at = now(),
            expires_at = now() + make_interval(secs => $3::double precision)
      WHERE name = $1 AND owner = $2`,
    [name, owner, ttlSeconds],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function releaseRuntimeLock(
  client: SqlClient,
  name: string,
  owner: string,
): Promise<void> {
  await client.query("DELETE FROM runtime_locks WHERE name = $1 AND owner = $2", [name, owner]);
}

export async function isRuntimeLockHeld(client: SqlClient, name: string): Promise<boolean> {
  const row = await client.get<{ found: number }>(
    "SELECT 1 AS found FROM runtime_locks WHERE name = $1 AND expires_at > now() LIMIT 1",
    [name],
  );
  return Boolean(row);
}

export async function hasLiveCredentialLock(client: SqlClient): Promise<boolean> {
  const row = await client.get<{ found: number }>(
    `SELECT 1 AS found FROM runtime_locks
      WHERE name LIKE 'sync:credential:%' AND expires_at > now() LIMIT 1`,
  );
  return Boolean(row);
}

// ---------------------------------------------------------------------------
// Provider health
// ---------------------------------------------------------------------------

export async function providerCooldownUntil(
  client: SqlClient,
  workspaceId: string,
  credentialId: number,
): Promise<string | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ cooldown_until: string | null }>(
      "SELECT cooldown_until FROM provider_health WHERE workspace_id = $1 AND credential_id = $2",
      [workspaceId, credentialId],
    );
    return row?.cooldown_until ?? null;
  });
}

export async function saveProviderFailure(
  client: SqlClient,
  workspaceId: string,
  credentialId: number,
  cooldownUntil: string | null,
  code: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    // Provider health is auxiliary: a credential that still lives only in the legacy SQLite store
    // (or a workspace not yet present in PostgreSQL) must not make the sync itself fail.
    const credential = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM bank_credentials WHERE workspace_id = $1 AND id = $2",
      [workspaceId, credentialId],
    );
    if (!credential) return;
    await tx.query(
      `INSERT INTO provider_health
         (workspace_id, credential_id, consecutive_failures, cooldown_until, last_error_code, updated_at)
       VALUES ($1, $2, 1, $3, $4, now())
       ON CONFLICT (workspace_id, credential_id) DO UPDATE SET
         consecutive_failures = provider_health.consecutive_failures + 1,
         cooldown_until = COALESCE(EXCLUDED.cooldown_until, provider_health.cooldown_until),
         last_error_code = EXCLUDED.last_error_code,
         updated_at = now()`,
      [workspaceId, credentialId, cooldownUntil, code],
    );
  });
}

export async function saveProviderSuccess(
  client: SqlClient,
  workspaceId: string,
  credentialId: number,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const credential = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM bank_credentials WHERE workspace_id = $1 AND id = $2",
      [workspaceId, credentialId],
    );
    if (!credential) return;
    await tx.query(
      `INSERT INTO provider_health
         (workspace_id, credential_id, consecutive_failures, cooldown_until, last_error_code, updated_at)
       VALUES ($1, $2, 0, NULL, NULL, now())
       ON CONFLICT (workspace_id, credential_id) DO UPDATE SET
         consecutive_failures = 0,
         cooldown_until = NULL,
         last_error_code = NULL,
         updated_at = now()`,
      [workspaceId, credentialId],
    );
  });
}

export interface ProviderHealthRecord {
  workspaceId: number;
  credentialId: number;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  lastErrorCode: string | null;
}

export async function listProviderHealth(
  client: SqlClient,
  workspaceId: string,
): Promise<ProviderHealthRecord[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      workspaceId: string;
      credentialId: string;
      consecutiveFailures: number;
      cooldownUntil: string | null;
      lastErrorCode: string | null;
    }>(
      `SELECT workspace_id::text AS "workspaceId", credential_id::text AS "credentialId",
              consecutive_failures AS "consecutiveFailures", cooldown_until AS "cooldownUntil",
              last_error_code AS "lastErrorCode"
         FROM provider_health WHERE workspace_id = $1 ORDER BY credential_id`,
      [workspaceId],
    );
    return rows.map((row) => ({
      workspaceId: toNumber(row.workspaceId),
      credentialId: toNumber(row.credentialId),
      consecutiveFailures: toNumber(row.consecutiveFailures),
      cooldownUntil: row.cooldownUntil,
      lastErrorCode: row.lastErrorCode,
    }));
  });
}

// ---------------------------------------------------------------------------
// Source freshness inputs (the pure state classification stays in source-freshness.ts)
// ---------------------------------------------------------------------------

export interface SourceFreshnessProviderRow {
  provider: string;
  successAt: string | null;
}

export interface SourceFreshnessHealthRow {
  provider: string;
  lastErrorCode: string | null;
  cooldownUntil: string | null;
}

export interface SourceFreshnessInputs {
  providers: SourceFreshnessProviderRow[];
  health: SourceFreshnessHealthRow[];
}

export async function loadSourceFreshness(
  client: SqlClient,
  workspaceId: string,
): Promise<SourceFreshnessInputs> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const providers = await tx.all<SourceFreshnessProviderRow>(
      `WITH names AS (
         SELECT provider FROM bank_credentials WHERE workspace_id = $1
         UNION
         SELECT provider FROM sync_runs WHERE workspace_id = $1
       )
       SELECT n.provider,
              (SELECT to_char(COALESCE(sr.completed_at, sr.started_at) AT TIME ZONE 'UTC',
                              'YYYY-MM-DD HH24:MI:SS')
                 FROM sync_runs sr
                WHERE sr.workspace_id = $1 AND sr.provider = n.provider AND sr.status = 'completed'
                ORDER BY COALESCE(sr.completed_at, sr.started_at) DESC
                LIMIT 1) AS "successAt"
         FROM names n
        ORDER BY n.provider`,
      [workspaceId],
    );
    const health = await tx.all<SourceFreshnessHealthRow>(
      `SELECT bc.provider,
              ph.last_error_code AS "lastErrorCode",
              ph.cooldown_until AS "cooldownUntil"
         FROM provider_health ph
         JOIN bank_credentials bc ON bc.id = ph.credential_id
        WHERE bc.workspace_id = $1`,
      [workspaceId],
    );
    return { providers, health };
  });
}

// ---------------------------------------------------------------------------
// Post-processing helpers
// ---------------------------------------------------------------------------

export async function countExcludedMerchantMatches(
  client: SqlClient,
  workspaceId: string,
  syncRunId: number,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM transactions t
        WHERE t.workspace_id = $1 AND t.sync_run_id = $2 AND t.is_excluded = false
          AND EXISTS (
            SELECT 1 FROM excluded_merchants em
             WHERE em.workspace_id = t.workspace_id AND em.provider = t.provider
               AND em.merchant_key = COALESCE(t.merchant_key, t.description)
          )`,
      [workspaceId, syncRunId],
    );
    return toNumber(row?.n ?? 0);
  });
}

export async function insertShadowAudit(
  client: SqlClient,
  workspaceId: string,
  syncRunId: number | null | undefined,
  counts: Record<string, number>,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'worker', 'sync.post_process.shadow', 'sync_runs', $2, $3::jsonb)`,
      [workspaceId, syncRunId == null ? null : String(syncRunId), JSON.stringify(counts)],
    );
  });
}

export interface EnqueueChildJobInput {
  type: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  lane: "critical" | "maintenance";
  priority: number;
  maxAttempts: number;
}

/** Whether the stored PostgreSQL AI settings can build a provider (mirrors createAIProvider). */
export async function isAiProviderConfigured(
  client: SqlClient,
  workspaceId: string,
): Promise<boolean> {
  if (process.env.PENNY_PIP_KILL === "1" || process.env.PENNY_PIP_KILL === "true") return false;
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string; value: string }>(
      "SELECT key, value FROM settings WHERE key LIKE 'ai_%' OR key = 'pip_kill_switch'",
    );
    const values = new Map(rows.map((row) => [row.key, row.value]));
    if (values.get("pip_kill_switch") === "on") return false;
    const provider = values.get("ai_provider") ?? "none";
    const hasKey = (base: string) =>
      Boolean(
        values.get(`${base}_encrypted`) &&
        values.get(`${base}_iv`) &&
        values.get(`${base}_auth_tag`),
      );
    if (provider === "ollama") return true;
    if (provider === "openai") return hasKey("ai_openai_key");
    if (provider === "claude") return hasKey("ai_api_key");
    if (provider === "openai_compatible" || provider === "gemini_api") {
      return hasKey("ai_generic_key");
    }
    if (provider === "vertex") {
      return hasKey("ai_generic_key") && Boolean(values.get("ai_project"));
    }
    if (provider === "bedrock") return hasKey("ai_generic_key");
    return ["codex", "gemini", "opencode", "kilo"].includes(provider);
  });
}

export async function enqueueChildJob(
  client: SqlClient,
  workspaceId: string,
  input: EnqueueChildJobInput,
): Promise<{ id: number; created: boolean }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM jobs
        WHERE workspace_id = $1 AND type = $2 AND idempotency_key = $3 LIMIT 1`,
      [workspaceId, input.type, input.idempotencyKey],
    );
    if (existing) return { id: toNumber(existing.id), created: false };
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO jobs
         (workspace_id, type, lane, idempotency_key, payload_json, status, priority, run_after, max_attempts)
       VALUES ($1, $2, $3, $4, $5::jsonb, 'queued', $6,
               to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'), $7)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.type,
        input.lane,
        input.idempotencyKey,
        JSON.stringify(input.payload),
        input.priority,
        input.maxAttempts,
      ],
    );
    if (!inserted) throw new DomainError("Unable to enqueue job", "internal", 500);
    return { id: toNumber(inserted.id), created: true };
  });
}

interface GoalRuleRow {
  id: string;
  goalId: string;
  account: string;
  description: string;
  direction: number;
  fromDate: string;
  transactionSign: number;
}

/** Applies opt-in automatic goal rules after sync; ordinary saved rules only offer previews. */
export async function applyAutomaticGoalRules(
  client: SqlClient,
  workspaceId: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const rules = await tx.all<GoalRuleRow>(
      `SELECT id::text AS id, goal_id::text AS "goalId", account, description, direction,
              to_char(from_date, 'YYYY-MM-DD') AS "fromDate",
              transaction_sign AS "transactionSign"
         FROM goal_rules
        WHERE workspace_id = $1 AND enabled = true AND automatic = true
        ORDER BY id DESC`,
      [workspaceId],
    );
    for (const rule of rules) {
      const goalId = toNumber(rule.goalId);
      const goal = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM goals WHERE workspace_id = $1 AND id = $2",
        [workspaceId, goalId],
      );
      if (!goal) throw new DomainError("Goal not found", "not_found", 404);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(rule.fromDate) ||
        !rule.account ||
        !rule.description.trim() ||
        ![1, -1].includes(rule.direction)
      ) {
        throw new DomainError("Invalid rule", "validation_failed", 400);
      }
      const sign = rule.transactionSign === 1 ? 1 : -1;
      const matches = await tx.all<{
        transactionId: string;
        description: string;
        date: string;
        contribution: string;
        goalId: string;
      }>(
        `SELECT t.id::text AS "transactionId", t.description,
                to_char(t.date, 'YYYY-MM-DD') AS date,
                (ABS(t.charged_amount) * $2::numeric)::text AS contribution,
                $3::text AS "goalId"
           FROM transactions t
          WHERE t.workspace_id = $1
            AND t.account_number = $4
            AND strpos(lower(t.description), lower($5)) > 0
            AND t.date >= $6::date
            AND t.charged_amount * $7::numeric > 0
            AND t.kind = 'transfer' AND t.status = 'completed'
            AND t.is_excluded = false AND t.deleted_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM goal_links l WHERE l.transaction_id = t.id)
          ORDER BY t.date DESC
          LIMIT 201`,
        [
          workspaceId,
          rule.direction,
          goalId,
          rule.account,
          rule.description,
          rule.fromDate,
          sign,
        ],
      );
      if (matches.length === 0 || matches.length > 200) continue;
      for (const match of matches) {
        await tx.query(
          `INSERT INTO goal_links (transaction_id, goal_id, contribution)
           VALUES ($1, $2, $3) ON CONFLICT (transaction_id) DO NOTHING`,
          [toNumber(match.transactionId), toNumber(match.goalId), match.contribution],
        );
      }
      await tx.query(
        `INSERT INTO control_audit (workspace_id, action, before_json, after_json)
         VALUES ($1, 'rule-apply', '[]'::jsonb, $2::jsonb)`,
        [workspaceId, JSON.stringify(matches)],
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Captured card charges from email ingestion
// ---------------------------------------------------------------------------

export interface CapturedChargeInput {
  amount: number;
  description: string;
  date: string;
  last4?: string;
}

async function placeholderSyncRun(
  tx: SqlClient,
  workspaceId: string,
  provider: string,
): Promise<string> {
  const existing = await tx.get<{ id: string }>(
    "SELECT id::text AS id FROM sync_runs WHERE workspace_id = $1 AND provider = $2 LIMIT 1",
    [workspaceId, provider],
  );
  if (existing) return existing.id;
  const inserted = await tx.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, $2, '1970-01-01', '1970-01-01', 'completed', '1970-01-01')
     RETURNING id::text AS id`,
    [workspaceId, provider],
  );
  if (!inserted) throw new DomainError("Unable to create the transaction", "internal", 500);
  return inserted.id;
}

export async function createCapturedCharge(
  client: SqlClient,
  workspaceId: string,
  charge: CapturedChargeInput,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const matches = charge.last4
      ? await tx.all<{ accountNumber: string }>(
          `SELECT DISTINCT account_number AS "accountNumber" FROM transactions
            WHERE workspace_id = $1 AND provider NOT IN ('cash','manual')
              AND right(account_number, char_length($2)) = $2`,
          [workspaceId, charge.last4],
        )
      : [];
    const account = matches.length === 1 ? matches[0].accountNumber : "cash";
    const provider = account === "cash" ? "cash" : "manual";
    let credentialId: string | null = null;
    if (account !== "cash") {
      const credential = await tx.get<{ c: string | null }>(
        `SELECT credential_id::text AS c FROM transactions
          WHERE workspace_id = $1 AND account_number = $2 AND credential_id IS NOT NULL LIMIT 1`,
        [workspaceId, account],
      );
      credentialId = credential?.c ?? null;
    }
    const amount = Math.round((charge.amount + Number.EPSILON) * 100) / 100;
    const signed = -amount;
    const runId = await placeholderSyncRun(tx, workspaceId, provider);
    const dedupHash = `sms:${provider}:${randomUUID()}`;
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, memo, type, status, provider, credential_id,
          sync_run_id, dedup_hash, kind, owner, category_id, category_source, is_excluded,
          business_share_pct, merchant_key, memo_source, description_source)
       VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', $5, NULL, 'normal', 'pending', $6, $7,
               $8, $9, 'expense', NULL, NULL, NULL, false, 0, $10, 'user', 'user')
       RETURNING id::text AS id`,
      [
        workspaceId,
        account,
        charge.date,
        signed,
        charge.description,
        provider,
        credentialId,
        runId,
        dedupHash,
        normalizeMerchant(charge.description),
      ],
    );
    if (!inserted) throw new DomainError("Unable to create the captured charge", "internal", 500);
    return toNumber(inserted.id);
  });
}
