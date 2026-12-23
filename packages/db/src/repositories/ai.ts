import { randomUUID } from "node:crypto";
import { withWorkspace, type SqlClient } from "../client";

export type PipLocale = "he" | "en" | "ru" | "fr";
export type PipRole = "user" | "assistant";
export type PipRiskTier = "read" | "memory" | "local-write" | "destructive" | "external";
export type PipToolStatus = "ok" | "error" | "blocked";
export type PipMessageStatus = "complete" | "failed" | "blocked";
export type PipAgentRunStatus = "ok" | "fallback" | "failed" | "blocked";
export type PipBriefingChannel = "in_app" | "telegram" | "email" | "push";
export type PipBriefingFeedback = "helpful" | "not_helpful" | "acted" | "dismissed";

export interface PipEvidence {
  id: string;
  kind: string;
  label: string;
  value?: string;
  sourceIds?: string[];
  asOf?: string;
}

export interface PipThread {
  id: number;
  title: string;
  locale: PipLocale;
  autonomyLevel: number;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
}

export interface PipToolCallView {
  id: number;
  tool: string;
  riskTier: PipRiskTier;
  status: PipToolStatus;
  evidenceId: string | null;
  durationMs: number;
  arguments: Record<string, unknown>;
}

export interface PipMessage {
  id: number;
  threadId: number;
  role: PipRole;
  content: string;
  evidence: PipEvidence[];
  toolCalls: PipToolCallView[];
  createdAt: string;
}

export interface PipConsent {
  provider: string;
  scopes: string[];
  granted: boolean;
  updatedAt: string;
}

export interface PipMemoryRow {
  id: number;
  kind: string;
  key: string;
  value: unknown;
  source: string;
  confidence: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PipBriefing {
  asOf: string;
  generatedAt: string;
  items: {
    key: string;
    tone: "act" | "watch" | "good";
    title: string;
    body: string;
    evidence: PipEvidence[];
    action?: { href: string; label: string };
  }[];
}

export interface McpDraftRow {
  id: number;
  workspaceId: number;
  tool: string;
  args: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  appliedAt: string | null;
  undo: unknown;
}

export interface PipSettingsRecord {
  workspaceMode: string | null;
  globalMode: string | null;
  killSwitch: string | null;
  provider: string | null;
  ollamaUrl: string | null;
  ollamaModel: string | null;
  mcpWrite: boolean;
  planStartDay: number;
}

const WALL = "YYYY-MM-DD HH24:MI:SS";
const wall = (column: string) => `to_char(${column} AT TIME ZONE 'Asia/Jerusalem', '${WALL}')`;

const toNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

function parseJson(raw: unknown, fallback: unknown): unknown {
  if (raw == null) return fallback;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }
  return raw;
}

function parseArray<T>(raw: unknown): T[] {
  const parsed = parseJson(raw, []);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

function parseObject(raw: unknown): Record<string, unknown> {
  const parsed = parseJson(raw, {});
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = Math.trunc(toNumber(value));
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function normalizeTag(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const tag = value.trim().replace(/\s+/g, " ");
  return tag && tag.length <= 40 ? tag : null;
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
  actor = "user",
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      workspaceId,
      actor,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

const THREAD_SELECT = `SELECT id::text AS id, title, locale, autonomy_level,
  ${wall("created_at")} AS created_at, ${wall("updated_at")} AS updated_at,
  ${wall("last_message_at")} AS last_message_at
  FROM pip_threads`;

interface ThreadRow {
  id: string;
  title: string;
  locale: PipLocale;
  autonomy_level: number;
  created_at: string;
  updated_at: string;
  last_message_at: string | null;
}

const threadOf = (row: ThreadRow): PipThread => ({
  id: Number(row.id),
  title: row.title,
  locale: row.locale,
  autonomyLevel: Number(row.autonomy_level),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  lastMessageAt: row.last_message_at,
});

async function getThreadIn(
  tx: SqlClient,
  workspaceId: string,
  threadId: number,
): Promise<PipThread | null> {
  const row = await tx.get<ThreadRow>(
    `${THREAD_SELECT} WHERE workspace_id = $1 AND id = $2 AND status != 'deleted'`,
    [workspaceId, threadId],
  );
  return row ? threadOf(row) : null;
}

export async function createPipThread(
  client: SqlClient,
  workspaceId: string,
  input: { profileId: number | null; locale: PipLocale; title?: string },
): Promise<PipThread> {
  const title = (input.title ?? (input.locale === "he" ? "שיחה חדשה" : "New conversation")).slice(
    0,
    120,
  );
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_threads (workspace_id, profile_id, title, locale, last_message_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING id::text AS id`,
      [workspaceId, input.profileId, title, input.locale],
    );
    if (!row) throw new Error("[pip] could not create thread");
    const thread = await getThreadIn(tx, workspaceId, Number(row.id));
    if (!thread) throw new Error("[pip] could not read thread");
    await audit(tx, workspaceId, "pip.thread.create", "pip_threads", thread.id, null, thread);
    return thread;
  });
}

export async function getPipThread(
  client: SqlClient,
  workspaceId: string,
  threadId: number,
): Promise<PipThread | null> {
  return withWorkspace(client, workspaceId, (tx) => getThreadIn(tx, workspaceId, threadId));
}

export async function listPipThreads(
  client: SqlClient,
  workspaceId: string,
  limit = 30,
): Promise<PipThread[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<ThreadRow>(
      `${THREAD_SELECT}
       WHERE workspace_id = $1 AND status = 'active'
       ORDER BY COALESCE(last_message_at, updated_at) DESC, id DESC LIMIT $2`,
      [workspaceId, clampInt(limit, 1, 100, 30)],
    );
    return rows.map(threadOf);
  });
}

export async function deletePipThread(
  client: SqlClient,
  workspaceId: string,
  threadId: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await getThreadIn(tx, workspaceId, threadId);
    const result = await tx.query("DELETE FROM pip_threads WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      threadId,
    ]);
    const deleted = (result.rowCount ?? 0) > 0;
    if (deleted)
      await audit(tx, workspaceId, "pip.thread.delete", "pip_threads", threadId, before, null);
    return deleted;
  });
}

export async function addPipMessage(
  client: SqlClient,
  workspaceId: string,
  input: {
    threadId: number;
    role: PipRole;
    content: string;
    evidence?: PipEvidence[];
    status?: PipMessageStatus;
    requestId?: string | null;
    provider?: string | null;
    model?: string | null;
    promptTokens?: number;
    completionTokens?: number;
    costMicros?: number;
  },
): Promise<PipMessage> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_messages
         (thread_id, workspace_id, role, content, evidence_json, status, request_id, provider, model,
          prompt_tokens, completion_tokens, cost_micros)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id::text AS id`,
      [
        input.threadId,
        workspaceId,
        input.role,
        input.content.slice(0, 20_000),
        JSON.stringify(input.evidence ?? []),
        input.status ?? "complete",
        input.requestId ?? null,
        input.provider ?? null,
        input.model ?? null,
        Math.max(0, Math.trunc(input.promptTokens ?? 0)),
        Math.max(0, Math.trunc(input.completionTokens ?? 0)),
        Math.max(0, Math.trunc(input.costMicros ?? 0)),
      ],
    );
    if (!row) throw new Error("[pip] could not store message");
    const id = Number(row.id);
    await tx.query(
      `UPDATE pip_threads SET last_message_at = now(), updated_at = now()
       WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, input.threadId],
    );
    const message: PipMessage = {
      id,
      threadId: input.threadId,
      role: input.role,
      content: input.content,
      evidence: input.evidence ?? [],
      toolCalls: [],
      createdAt: new Date().toISOString(),
    };
    await audit(tx, workspaceId, "pip.message.create", "pip_messages", id, null, {
      threadId: input.threadId,
      role: input.role,
      status: input.status ?? "complete",
    });
    return message;
  });
}

interface MessageRow {
  id: string;
  thread_id: string;
  role: PipRole;
  content: string;
  evidence_json: unknown;
  created_at: string;
}

interface ToolCallRow {
  id: string;
  message_id: string | null;
  tool_name: string;
  risk_tier: PipRiskTier;
  status: PipToolStatus;
  evidence_id: string | null;
  duration_ms: number;
  arguments_json: unknown;
}

export async function listPipMessages(
  client: SqlClient,
  workspaceId: string,
  threadId: number,
  limit = 60,
): Promise<PipMessage[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<MessageRow>(
      `SELECT id::text AS id, thread_id::text AS thread_id, role, content, evidence_json,
              ${wall("created_at")} AS created_at
       FROM (
         SELECT id, thread_id, role, content, evidence_json, created_at
         FROM pip_messages WHERE workspace_id = $1 AND thread_id = $2
         ORDER BY created_at DESC, id DESC LIMIT $3
       ) sub ORDER BY created_at ASC, id ASC`,
      [workspaceId, threadId, clampInt(limit, 1, 200, 60)],
    );
    const toolRows = await tx.all<ToolCallRow>(
      `SELECT id::text AS id, message_id::text AS message_id, tool_name, risk_tier, status,
              evidence_id, duration_ms, arguments_json
       FROM pip_tool_calls WHERE workspace_id = $1 AND thread_id = $2 ORDER BY id`,
      [workspaceId, threadId],
    );
    const byMessage = new Map<number, PipToolCallView[]>();
    for (const row of toolRows) {
      if (row.message_id == null) continue;
      const messageId = Number(row.message_id);
      const list = byMessage.get(messageId) ?? [];
      list.push({
        id: Number(row.id),
        tool: row.tool_name,
        riskTier: row.risk_tier,
        status: row.status,
        evidenceId: row.evidence_id,
        durationMs: Number(row.duration_ms),
        arguments: parseObject(row.arguments_json),
      });
      byMessage.set(messageId, list);
    }
    return rows.map((row) => ({
      id: Number(row.id),
      threadId: Number(row.thread_id),
      role: row.role,
      content: row.content,
      evidence: parseArray<PipEvidence>(row.evidence_json),
      toolCalls: byMessage.get(Number(row.id)) ?? [],
      createdAt: row.created_at,
    }));
  });
}

export async function addPipToolCall(
  client: SqlClient,
  workspaceId: string,
  input: {
    threadId: number;
    messageId?: number | null;
    tool: string;
    riskTier: PipRiskTier;
    arguments: unknown;
    result?: unknown;
    evidenceId?: string | null;
    status: PipToolStatus;
    durationMs: number;
    errorCode?: string | null;
  },
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_tool_calls
         (thread_id, message_id, workspace_id, tool_name, risk_tier, arguments_json, result_json,
          evidence_id, status, duration_ms, error_code)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11)
       RETURNING id::text AS id`,
      [
        input.threadId,
        input.messageId ?? null,
        workspaceId,
        input.tool.slice(0, 80),
        input.riskTier,
        JSON.stringify(input.arguments ?? {}).slice(0, 16_000),
        input.result === undefined ? null : JSON.stringify(input.result).slice(0, 64_000),
        input.evidenceId ?? null,
        input.status,
        Math.max(0, Math.trunc(input.durationMs)),
        input.errorCode ?? null,
      ],
    );
    if (!row) throw new Error("[pip] could not store tool call");
    const id = Number(row.id);
    await audit(tx, workspaceId, "pip.tool_call.create", "pip_tool_calls", id, null, {
      threadId: input.threadId,
      tool: input.tool.slice(0, 80),
      status: input.status,
    });
    return id;
  });
}

export async function attachPipToolCalls(
  client: SqlClient,
  workspaceId: string,
  messageId: number,
  ids: number[],
): Promise<void> {
  if (ids.length === 0) return;
  await withWorkspace(client, workspaceId, async (tx) => {
    const placeholders = ids.map((_, index) => `$${index + 3}`).join(", ");
    const result = await tx.query(
      `UPDATE pip_tool_calls SET message_id = $2
       WHERE workspace_id = $1 AND id IN (${placeholders})
         AND thread_id = (SELECT thread_id FROM pip_messages WHERE workspace_id = $1 AND id = $2)`,
      [workspaceId, messageId, ...ids],
    );
    if ((result.rowCount ?? 0) > 0)
      await audit(tx, workspaceId, "pip.tool_call.attach", "pip_messages", messageId, null, {
        toolCallIds: ids,
      });
  });
}

export async function pipMessageExists(
  client: SqlClient,
  workspaceId: string,
  threadId: number,
  messageId: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ found: number }>(
      `SELECT 1 AS found FROM pip_messages
       WHERE workspace_id = $1 AND thread_id = $2 AND id = $3`,
      [workspaceId, threadId, messageId],
    );
    return Boolean(row);
  });
}

export async function addPipFeedback(
  client: SqlClient,
  workspaceId: string,
  input: {
    threadId: number;
    messageId: number;
    helpful: boolean;
    reason?: string | null;
  },
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_feedback (workspace_id, thread_id, message_id, helpful, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text AS id`,
      [
        workspaceId,
        input.threadId,
        input.messageId,
        input.helpful ? 1 : 0,
        input.reason?.slice(0, 500) ?? null,
      ],
    );
    await audit(tx, workspaceId, "pip.feedback.create", "pip_feedback", row?.id ?? "0", null, {
      threadId: input.threadId,
      messageId: input.messageId,
      helpful: input.helpful,
    });
  });
}

export async function latestPipFeedback(
  client: SqlClient,
  workspaceId: string,
  messageId: number,
): Promise<boolean | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ helpful: number }>(
      `SELECT helpful FROM pip_feedback
       WHERE workspace_id = $1 AND message_id = $2
       ORDER BY id DESC LIMIT 1`,
      [workspaceId, messageId],
    );
    return row ? Number(row.helpful) === 1 : null;
  });
}

export async function listPipConsents(
  client: SqlClient,
  workspaceId: string,
): Promise<PipConsent[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      provider: string;
      scopes_json: unknown;
      granted: boolean;
      updated_at: string;
    }>(
      `SELECT provider, scopes_json, granted, ${wall("updated_at")} AS updated_at
       FROM pip_consents WHERE workspace_id = $1 ORDER BY provider`,
      [workspaceId],
    );
    return rows.map((row) => ({
      provider: row.provider,
      scopes: parseArray<string>(row.scopes_json).filter((s) => typeof s === "string"),
      granted: row.granted === true,
      updatedAt: row.updated_at,
    }));
  });
}

export async function setPipConsent(
  client: SqlClient,
  workspaceId: string,
  input: { provider: string; scopes: string[]; granted: boolean },
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ granted: boolean; scopes_json: unknown }>(
      `SELECT granted, scopes_json FROM pip_consents WHERE workspace_id = $1 AND provider = $2`,
      [workspaceId, input.provider.slice(0, 60)],
    );
    await tx.query(
      `INSERT INTO pip_consents (workspace_id, provider, scopes_json, granted, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, now())
       ON CONFLICT (workspace_id, provider) DO UPDATE SET
         scopes_json = EXCLUDED.scopes_json, granted = EXCLUDED.granted, updated_at = now()`,
      [
        workspaceId,
        input.provider.slice(0, 60),
        JSON.stringify(input.scopes.slice(0, 20)),
        input.granted,
      ],
    );
    await audit(
      tx,
      workspaceId,
      "pip.consent.update",
      "pip_consents",
      input.provider.slice(0, 60),
      before ?? null,
      {
        scopes: input.scopes.slice(0, 20),
        granted: input.granted,
      },
    );
  });
}

export async function hasPipConsent(
  client: SqlClient,
  workspaceId: string,
  provider: string,
  requiredScope?: string | readonly string[],
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ granted: boolean; scopes_json: unknown }>(
      `SELECT granted, scopes_json FROM pip_consents WHERE workspace_id = $1 AND provider = $2`,
      [workspaceId, provider],
    );
    if (row?.granted !== true) return false;
    const required =
      requiredScope == null ? [] : Array.isArray(requiredScope) ? requiredScope : [requiredScope];
    if (required.length === 0) return true;
    const scopes = parseArray<string>(row.scopes_json);
    return required.every((scope) => scopes.includes(scope));
  });
}

const MEMORY_SELECT = `SELECT id::text AS id, kind, key, value_json, source, confidence,
  ${wall("expires_at")} AS expires_at, ${wall("created_at")} AS created_at,
  ${wall("updated_at")} AS updated_at FROM pip_memory`;

interface MemoryDbRow {
  id: string;
  kind: string;
  key: string;
  value_json: unknown;
  source: string;
  confidence: string | number;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

const memoryOf = (row: MemoryDbRow): PipMemoryRow => ({
  id: Number(row.id),
  kind: row.kind,
  key: row.key,
  value: parseJson(row.value_json, null),
  source: row.source,
  confidence: toNumber(row.confidence),
  expiresAt: row.expires_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function readPipMemory(
  client: SqlClient,
  workspaceId: string,
  profileId: number | null,
  kind?: string,
): Promise<PipMemoryRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<MemoryDbRow>(
      `${MEMORY_SELECT}
       WHERE workspace_id = $1 AND (profile_id = $2::bigint OR profile_id IS NULL)
         AND (expires_at IS NULL OR expires_at > now())
         ${kind ? "AND kind = $3" : ""}
       ORDER BY updated_at DESC, id DESC LIMIT 50`,
      kind ? [workspaceId, profileId, kind] : [workspaceId, profileId],
    );
    return rows.map(memoryOf);
  });
}

export async function addPipMemory(
  client: SqlClient,
  workspaceId: string,
  input: {
    profileId: number | null;
    kind: string;
    key: string;
    value: unknown;
    source: "user" | "pip" | "import";
    confidence: number;
    expiresAt: string | null;
  },
): Promise<PipMemoryRow> {
  const key = input.key.slice(0, 80);
  return withWorkspace(client, workspaceId, async (tx) => {
    const existing = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM pip_memory
       WHERE workspace_id = $1 AND COALESCE(profile_id, 0) = COALESCE($2::bigint, 0)
         AND kind = $3 AND key = $4`,
      [workspaceId, input.profileId, input.kind, key],
    );
    let row: MemoryDbRow | undefined;
    if (existing) {
      row = await tx.get<MemoryDbRow>(
        `UPDATE pip_memory
         SET value_json = $3::jsonb, source = $4, confidence = $5, expires_at = $6::timestamptz,
             updated_at = now()
         WHERE workspace_id = $1 AND id = $2
         RETURNING id::text AS id, kind, key, value_json, source, confidence,
           ${wall("expires_at")} AS expires_at, ${wall("created_at")} AS created_at,
           ${wall("updated_at")} AS updated_at`,
        [
          workspaceId,
          existing.id,
          JSON.stringify(input.value),
          input.source,
          input.confidence,
          input.expiresAt,
        ],
      );
    } else {
      row = await tx.get<MemoryDbRow>(
        `INSERT INTO pip_memory
           (workspace_id, profile_id, kind, key, value_json, source, confidence, expires_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::timestamptz)
         RETURNING id::text AS id, kind, key, value_json, source, confidence,
           ${wall("expires_at")} AS expires_at, ${wall("created_at")} AS created_at,
           ${wall("updated_at")} AS updated_at`,
        [
          workspaceId,
          input.profileId,
          input.kind,
          key,
          JSON.stringify(input.value),
          input.source,
          input.confidence,
          input.expiresAt,
        ],
      );
    }
    if (!row) throw new Error("[pip] could not store memory");
    const memory = memoryOf(row);
    await audit(
      tx,
      workspaceId,
      existing ? "pip.memory.update" : "pip.memory.create",
      "pip_memory",
      memory.id,
      null,
      memory,
    );
    return memory;
  });
}

export async function updatePipMemory(
  client: SqlClient,
  workspaceId: string,
  input: {
    profileId: number | null;
    id: number;
    kind: string;
    key: string;
    value: unknown;
    expiresAt: string | null;
  },
): Promise<PipMemoryRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const beforeRow = await tx.get<MemoryDbRow>(
      `${MEMORY_SELECT} WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, input.id],
    );
    const row = await tx.get<MemoryDbRow>(
      `UPDATE pip_memory
       SET kind = $4, key = $5, value_json = $6::jsonb, expires_at = $7::timestamptz,
           updated_at = now()
       WHERE id = $2 AND workspace_id = $1 AND (profile_id = $3::bigint OR profile_id IS NULL)
       RETURNING id::text AS id, kind, key, value_json, source, confidence,
         ${wall("expires_at")} AS expires_at, ${wall("created_at")} AS created_at,
         ${wall("updated_at")} AS updated_at`,
      [
        workspaceId,
        input.id,
        input.profileId,
        input.kind,
        input.key.slice(0, 80),
        JSON.stringify(input.value),
        input.expiresAt,
      ],
    );
    if (!row) return null;
    const memory = memoryOf(row);
    await audit(
      tx,
      workspaceId,
      "pip.memory.update",
      "pip_memory",
      memory.id,
      beforeRow ? memoryOf(beforeRow) : null,
      memory,
    );
    return memory;
  });
}

export async function deletePipMemory(
  client: SqlClient,
  workspaceId: string,
  profileId: number | null,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<MemoryDbRow>(
      `DELETE FROM pip_memory
       WHERE workspace_id = $1 AND id = $2 AND (profile_id = $3::bigint OR profile_id IS NULL)
       RETURNING id::text AS id, kind, key, value_json, source, confidence,
         ${wall("expires_at")} AS expires_at, ${wall("created_at")} AS created_at,
         ${wall("updated_at")} AS updated_at`,
      [workspaceId, id, profileId],
    );
    if (!row) return false;
    await audit(tx, workspaceId, "pip.memory.delete", "pip_memory", id, memoryOf(row), null);
    return true;
  });
}

export async function addPipAgentRun(
  client: SqlClient,
  workspaceId: string,
  input: {
    threadId: number;
    requestId: string;
    provider: string | null;
    model: string | null;
    status: PipAgentRunStatus;
    steps: number;
    toolCallCount: number;
    promptTokens: number;
    completionTokens: number;
    costMicros: number;
    latencyMs: number;
    errorCode?: string | null;
  },
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_agent_runs
         (workspace_id, thread_id, request_id, provider, model, status, steps, tool_call_count,
          prompt_tokens, completion_tokens, cost_micros, latency_ms, error_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.threadId,
        input.requestId,
        input.provider,
        input.model,
        input.status,
        Math.max(0, Math.trunc(input.steps)),
        Math.max(0, Math.trunc(input.toolCallCount)),
        Math.max(0, Math.trunc(input.promptTokens)),
        Math.max(0, Math.trunc(input.completionTokens)),
        Math.max(0, Math.trunc(input.costMicros)),
        Math.max(0, Math.trunc(input.latencyMs)),
        input.errorCode ?? null,
      ],
    );
    await audit(tx, workspaceId, "pip.agent_run.create", "pip_agent_runs", row?.id ?? "0", null, {
      threadId: input.threadId,
      status: input.status,
    });
  });
}

export async function hasPipBriefingDelivery(
  client: SqlClient,
  workspaceId: string,
  asOf: string,
  channel: PipBriefingChannel,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ found: number }>(
      `SELECT 1 AS found FROM pip_briefings
       WHERE workspace_id = $1 AND as_of = $2::date AND channel = $3 AND delivered_at IS NOT NULL`,
      [workspaceId, asOf, channel],
    );
    return Boolean(row);
  });
}

export async function savePipBriefing(
  client: SqlClient,
  workspaceId: string,
  input: { asOf: string; locale: PipLocale; briefing: PipBriefing; channel?: PipBriefingChannel },
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const channel = input.channel ?? "in_app";
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_briefings (workspace_id, as_of, locale, payload_json, channel, delivered_at)
       VALUES ($1, $2::date, $3, $4::jsonb, $5, now())
       ON CONFLICT (workspace_id, as_of, channel, locale) DO UPDATE SET
         payload_json = EXCLUDED.payload_json, status = 'ready', delivered_at = now()
       RETURNING id::text AS id`,
      [workspaceId, input.asOf, input.locale, JSON.stringify(input.briefing), channel],
    );
    await audit(tx, workspaceId, "pip.briefing.save", "pip_briefings", row?.id ?? "0", null, {
      asOf: input.asOf,
      locale: input.locale,
      channel,
    });
  });
}

export async function latestPipBriefing(
  client: SqlClient,
  workspaceId: string,
  locale: PipLocale = "he",
): Promise<PipBriefing | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ payload_json: unknown }>(
      `SELECT payload_json FROM pip_briefings
       WHERE workspace_id = $1 AND channel = 'in_app' AND locale = $2
       ORDER BY as_of DESC, id DESC LIMIT 1`,
      [workspaceId, locale],
    );
    if (!row) return null;
    const parsed = parseJson(row.payload_json, null);
    return parsed && typeof parsed === "object" ? (parsed as PipBriefing) : null;
  });
}

export async function setPipBriefingFeedback(
  client: SqlClient,
  workspaceId: string,
  input: { asOf: string; locale: PipLocale; feedback: PipBriefingFeedback },
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE pip_briefings SET feedback = $1, status = 'feedback'
       WHERE workspace_id = $2 AND as_of = $3::date AND channel = 'in_app' AND locale = $4`,
      [input.feedback, workspaceId, input.asOf, input.locale],
    );
    await audit(tx, workspaceId, "pip.briefing.feedback", "pip_briefings", input.asOf, null, {
      feedback: input.feedback,
      updated: result.rowCount ?? 0,
    });
  });
}

export async function savePipEvalRun(
  client: SqlClient,
  workspaceId: string,
  input: { suite: string; total: number; passed: number; failed: number; payload: unknown },
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO pip_eval_runs (workspace_id, suite, total, passed, failed, payload_json)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb) RETURNING id::text AS id`,
      [
        workspaceId,
        input.suite,
        input.total,
        input.passed,
        input.failed,
        JSON.stringify(input.payload).slice(0, 64_000),
      ],
    );
    await audit(tx, workspaceId, "pip.eval_run.create", "pip_eval_runs", row?.id ?? "0", null, {
      suite: input.suite,
      total: input.total,
      passed: input.passed,
      failed: input.failed,
    });
  });
}

export async function prunePipRetention(
  client: SqlClient,
  workspaceId: string,
  messageDays = 90,
  memoryDays = 730,
): Promise<{
  messages: number;
  memory: number;
  runs: number;
  briefings: number;
  evaluations: number;
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const messages = await tx.query(
      `DELETE FROM pip_messages
       WHERE workspace_id = $1 AND created_at < now() - ($2 * interval '1 day')`,
      [workspaceId, Math.max(1, Math.trunc(messageDays))],
    );
    const memory = await tx.query(
      `DELETE FROM pip_memory
       WHERE workspace_id = $1 AND (
         (expires_at IS NOT NULL AND expires_at < now())
         OR updated_at < now() - ($2 * interval '1 day')
       )`,
      [workspaceId, Math.max(30, Math.trunc(memoryDays))],
    );
    const runs = await tx.query(
      `DELETE FROM pip_agent_runs
       WHERE workspace_id = $1 AND created_at < now() - interval '180 days'`,
      [workspaceId],
    );
    const briefings = await tx.query(
      `DELETE FROM pip_briefings
       WHERE workspace_id = $1 AND created_at < now() - interval '365 days'`,
      [workspaceId],
    );
    const evaluations = await tx.query(
      `DELETE FROM pip_eval_runs
       WHERE workspace_id = $1 AND created_at < now() - interval '365 days'`,
      [workspaceId],
    );
    const counts = {
      messages: messages.rowCount ?? 0,
      memory: memory.rowCount ?? 0,
      runs: runs.rowCount ?? 0,
      briefings: briefings.rowCount ?? 0,
      evaluations: evaluations.rowCount ?? 0,
    };
    await audit(tx, workspaceId, "pip.retention.prune", "pip_data", "retention", null, counts);
    return counts;
  });
}

export async function exportPipData(
  client: SqlClient,
  workspaceId: string,
): Promise<{
  threads: PipThread[];
  messages: PipMessage[];
  consents: PipConsent[];
  memory: PipMemoryRow[];
  briefings: PipBriefing[];
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const threadRows = await tx.all<ThreadRow>(
      `${THREAD_SELECT}
       WHERE workspace_id = $1 AND status = 'active'
       ORDER BY COALESCE(last_message_at, updated_at) DESC, id DESC LIMIT 100`,
      [workspaceId],
    );
    const threads = threadRows.map(threadOf);
    const messages: PipMessage[] = [];
    for (const thread of threads) {
      const rows = await tx.all<MessageRow>(
        `SELECT id::text AS id, thread_id::text AS thread_id, role, content, evidence_json,
                ${wall("created_at")} AS created_at
         FROM pip_messages WHERE workspace_id = $1 AND thread_id = $2
         ORDER BY created_at ASC, id ASC LIMIT 200`,
        [workspaceId, thread.id],
      );
      messages.push(
        ...rows.map((row) => ({
          id: Number(row.id),
          threadId: Number(row.thread_id),
          role: row.role,
          content: row.content,
          evidence: parseArray<PipEvidence>(row.evidence_json),
          toolCalls: [],
          createdAt: row.created_at,
        })),
      );
    }
    const consentRows = await tx.all<{
      provider: string;
      scopes_json: unknown;
      granted: boolean;
      updated_at: string;
    }>(
      `SELECT provider, scopes_json, granted, ${wall("updated_at")} AS updated_at
       FROM pip_consents WHERE workspace_id = $1 ORDER BY provider`,
      [workspaceId],
    );
    const memoryRows = await tx.all<MemoryDbRow>(
      `${MEMORY_SELECT}
       WHERE workspace_id = $1 AND profile_id IS NULL
       ORDER BY updated_at DESC, id DESC LIMIT 50`,
      [workspaceId],
    );
    const briefingRows = await tx.all<{ payload_json: unknown }>(
      `SELECT payload_json FROM pip_briefings
       WHERE workspace_id = $1 ORDER BY as_of DESC, id DESC LIMIT 30`,
      [workspaceId],
    );
    const briefings: PipBriefing[] = [];
    for (const row of briefingRows) {
      const parsed = parseJson(row.payload_json, null);
      if (parsed && typeof parsed === "object") briefings.push(parsed as PipBriefing);
    }
    return {
      threads,
      messages,
      consents: consentRows.map((row) => ({
        provider: row.provider,
        scopes: parseArray<string>(row.scopes_json),
        granted: row.granted === true,
        updatedAt: row.updated_at,
      })),
      memory: memoryRows.map(memoryOf),
      briefings,
    };
  });
}

export async function wipePipData(client: SqlClient, workspaceId: string): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const threads = await tx.query("DELETE FROM pip_threads WHERE workspace_id = $1", [
      workspaceId,
    ]);
    const memory = await tx.query("DELETE FROM pip_memory WHERE workspace_id = $1", [workspaceId]);
    const consents = await tx.query("DELETE FROM pip_consents WHERE workspace_id = $1", [
      workspaceId,
    ]);
    const briefings = await tx.query("DELETE FROM pip_briefings WHERE workspace_id = $1", [
      workspaceId,
    ]);
    const runs = await tx.query("DELETE FROM pip_agent_runs WHERE workspace_id = $1", [
      workspaceId,
    ]);
    const approvals = await tx.query("DELETE FROM pip_approvals WHERE workspace_id = $1", [
      workspaceId,
    ]);
    const evaluations = await tx.query("DELETE FROM pip_eval_runs WHERE workspace_id = $1", [
      workspaceId,
    ]);
    await audit(tx, workspaceId, "pip.wipe", "pip_data", "workspace", null, {
      threads: threads.rowCount ?? 0,
      memory: memory.rowCount ?? 0,
      consents: consents.rowCount ?? 0,
      briefings: briefings.rowCount ?? 0,
      runs: runs.rowCount ?? 0,
      approvals: approvals.rowCount ?? 0,
      evaluations: evaluations.rowCount ?? 0,
    });
  });
}

export async function getPipSettings(
  client: SqlClient,
  workspaceId: string,
): Promise<PipSettingsRecord> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const globalRows = await tx.all<{ key: string; value: string }>(
      `SELECT key, value FROM settings
       WHERE key IN ('pip_v2', 'pip_kill_switch', 'ai_provider', 'ai_ollama_url',
                     'ai_ollama_model', 'mcp_write')`,
    );
    const global = new Map(globalRows.map((row) => [row.key, row.value]));
    const localRows = await tx.all<{ key: string; value: string }>(
      `SELECT key, value FROM workspace_settings
       WHERE workspace_id = $1 AND key IN ('pip_v2', 'financial_plan')`,
      [workspaceId],
    );
    const local = new Map(localRows.map((row) => [row.key, row.value]));
    let planStartDay = 1;
    try {
      const plan = JSON.parse(local.get("financial_plan") ?? "{}") as { monthStartDay?: unknown };
      const day = Number(plan.monthStartDay);
      if (Number.isInteger(day) && day >= 1 && day <= 28) planStartDay = day;
    } catch {
      planStartDay = 1;
    }
    return {
      workspaceMode: local.get("pip_v2") ?? null,
      globalMode: global.get("pip_v2") ?? null,
      killSwitch: global.get("pip_kill_switch") ?? null,
      provider: global.get("ai_provider") ?? null,
      ollamaUrl: global.get("ai_ollama_url") ?? null,
      ollamaModel: global.get("ai_ollama_model") ?? null,
      mcpWrite: global.get("mcp_write") === "true",
      planStartDay,
    };
  });
}

export async function setPipWorkspaceMode(
  client: SqlClient,
  workspaceId: string,
  mode: "off" | "on",
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'pip_v2'",
      [workspaceId],
    );
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, 'pip_v2', $2, now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [workspaceId, mode],
    );
    await audit(
      tx,
      workspaceId,
      "pip.mode.update",
      "workspace_settings",
      "pip_v2",
      before?.value ?? null,
      mode,
    );
  });
}

export async function setPipKillSwitch(
  client: SqlClient,
  workspaceId: string,
  on: boolean,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'pip_kill_switch'",
    );
    await tx.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ('pip_kill_switch', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [on ? "on" : "off"],
    );
    await audit(
      tx,
      workspaceId,
      "ai.kill_switch.update",
      "settings",
      "pip_kill_switch",
      before?.value ?? null,
      on ? "on" : "off",
    );
  });
}

export async function mcpWriteEnabled(client: SqlClient, workspaceId: string): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'mcp_write'",
    );
    return row?.value === "true";
  });
}

export async function setMcpWriteEnabled(
  client: SqlClient,
  workspaceId: string,
  enabled: boolean,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'mcp_write'",
    );
    await tx.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ('mcp_write', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [enabled ? "true" : "false"],
    );
    await audit(
      tx,
      workspaceId,
      "ai.mcp_write.update",
      "settings",
      "mcp_write",
      before?.value ?? null,
      enabled ? "true" : "false",
    );
  });
}

export async function getPipProfileId(
  client: SqlClient,
  workspaceId: string,
  profileId: number | null,
): Promise<number | null> {
  if (profileId == null || !Number.isSafeInteger(profileId) || profileId <= 0) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      "SELECT id::text AS id FROM profiles WHERE workspace_id = $1 AND id = $2",
      [workspaceId, profileId],
    );
    return row ? Number(row.id) : null;
  });
}

const DRAFT_SELECT = `SELECT id::text AS id, workspace_id::text AS workspace_id, tool, args_json, status,
  ${wall("created_at")} AS created_at, ${wall("decided_at")} AS decided_at, decided_by,
  ${wall("applied_at")} AS applied_at, undo_json FROM mcp_drafts`;

interface DraftDbRow {
  id: string;
  workspace_id: string;
  tool: string;
  args_json: unknown;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  applied_at: string | null;
  undo_json: unknown;
}

const draftOf = (row: DraftDbRow): McpDraftRow => ({
  id: Number(row.id),
  workspaceId: Number(row.workspace_id),
  tool: row.tool,
  args: parseObject(row.args_json),
  status: row.status,
  createdAt: row.created_at,
  decidedAt: row.decided_at,
  decidedBy: row.decided_by,
  appliedAt: row.applied_at,
  undo: row.undo_json == null ? null : parseJson(row.undo_json, null),
});

async function getDraftIn(
  tx: SqlClient,
  workspaceId: string,
  id: number,
): Promise<McpDraftRow | null> {
  const row = await tx.get<DraftDbRow>(`${DRAFT_SELECT} WHERE workspace_id = $1 AND id = $2`, [
    workspaceId,
    id,
  ]);
  return row ? draftOf(row) : null;
}

export async function createMcpDraft(
  client: SqlClient,
  workspaceId: string,
  tool: string,
  args: Record<string, unknown>,
): Promise<McpDraftRow> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO mcp_drafts (workspace_id, tool, args_json)
       VALUES ($1, $2, $3::jsonb) RETURNING id::text AS id`,
      [workspaceId, tool, JSON.stringify(args)],
    );
    if (!row) throw new Error("[mcp] could not create draft");
    const draft = await getDraftIn(tx, workspaceId, Number(row.id));
    if (!draft) throw new Error("[mcp] could not read draft");
    await audit(tx, workspaceId, "mcp.draft.create", "mcp_drafts", draft.id, null, {
      tool,
      args,
    });
    return draft;
  });
}

export async function getMcpDraft(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<McpDraftRow | null> {
  return withWorkspace(client, workspaceId, (tx) => getDraftIn(tx, workspaceId, id));
}

export async function listMcpDrafts(
  client: SqlClient,
  workspaceId: string,
  status?: McpDraftRow["status"],
): Promise<McpDraftRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = status
      ? await tx.all<DraftDbRow>(
          `${DRAFT_SELECT} WHERE workspace_id = $1 AND status = $2
           ORDER BY created_at DESC, id DESC`,
          [workspaceId, status],
        )
      : await tx.all<DraftDbRow>(
          `${DRAFT_SELECT} WHERE workspace_id = $1 ORDER BY created_at DESC, id DESC`,
          [workspaceId],
        );
    return rows.map(draftOf);
  });
}

export async function decideMcpDraft(
  client: SqlClient,
  workspaceId: string,
  id: number,
  decision: "approved" | "rejected",
  by: string,
): Promise<McpDraftRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const draft = await getDraftIn(tx, workspaceId, id);
    if (!draft || draft.status !== "pending") return null;
    await tx.query(
      `UPDATE mcp_drafts SET status = $3, decided_at = now(), decided_by = $4
       WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, decision, by],
    );
    await tx.query("SELECT set_config('app.actor', 'mcp', true)");
    await audit(
      tx,
      workspaceId,
      `mcp.${decision}`,
      "mcp_drafts",
      id,
      { status: "pending" },
      { tool: draft.tool, args: draft.args },
      "mcp",
    );
    return getDraftIn(tx, workspaceId, id);
  });
}

export async function applyMcpDraft(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<{ ok: true; draft: McpDraftRow } | { ok: false; error: string }> {
  try {
    return await withWorkspace(client, workspaceId, async (tx) => {
      const draft = await getDraftIn(tx, workspaceId, id);
      if (!draft) return { ok: false as const, error: "draft not found" };
      if (draft.status !== "approved")
        return { ok: false as const, error: "draft is not approved" };
      if (draft.appliedAt) return { ok: false as const, error: "draft was already applied" };
      const args = draft.args;
      let undo: unknown = null;
      switch (draft.tool) {
        case "penny_set_category": {
          const transactionId = Number(args.transactionId);
          const previous = await tx.get<{ category_id: string | null }>(
            "SELECT category_id::text AS category_id FROM transactions WHERE workspace_id = $1 AND id = $2",
            [workspaceId, transactionId],
          );
          if (!previous) throw new Error("transaction not found");
          const category = await tx.get<{ id: string }>(
            "SELECT id::text AS id FROM categories WHERE workspace_id = $1 AND id = $2",
            [workspaceId, Number(args.categoryId)],
          );
          if (!category) throw new Error("Unknown category");
          await tx.query(
            `UPDATE transactions
             SET category_id = $3, category_source = 'user', category_origin = 'user',
                 needs_review = false, updated_at = now()
             WHERE workspace_id = $1 AND id = $2`,
            [workspaceId, transactionId, Number(args.categoryId)],
          );
          undo = {
            transactionId,
            categoryId: previous.category_id == null ? null : Number(previous.category_id),
          };
          break;
        }
        case "penny_add_transaction": {
          const kind = args.kind === "income" ? "income" : "expense";
          const account = args.accountId != null ? String(args.accountId) : "cash";
          const provider = account === "cash" ? "cash" : "manual";
          const date = String(args.date);
          const amount = Math.abs(toNumber(args.amount));
          const signed = kind === "income" ? amount : -amount;
          let run = await tx.get<{ id: string }>(
            "SELECT id::text AS id FROM sync_runs WHERE workspace_id = $1 AND provider = $2 ORDER BY id LIMIT 1",
            [workspaceId, provider],
          );
          if (!run) {
            run = await tx.get<{ id: string }>(
              `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
               VALUES ($1, $2, '1970-01-01T00:00:00Z', '1970-01-01T00:00:00Z', 'completed', '1970-01-01')
               RETURNING id::text AS id`,
              [workspaceId, provider],
            );
          }
          if (!run) throw new Error("could not create manual transaction");
          const inserted = await tx.get<{ id: string }>(
            `INSERT INTO transactions
               (workspace_id, account_number, date, processed_date, original_amount, original_currency,
                charged_amount, charged_currency, description, type, status, provider, sync_run_id,
                dedup_hash, kind, needs_review, is_excluded, category_source, category_origin,
                kind_source, description_source, origin)
             VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', $5, 'normal', 'completed',
                     $6, $7, $8, $9, false, false, 'user', 'user', 'user', 'user', 'manual')
             RETURNING id::text AS id`,
            [
              workspaceId,
              account,
              date,
              signed,
              String(args.description).trim(),
              provider,
              run.id,
              `manual:${randomUUID()}`,
              kind,
            ],
          );
          if (!inserted) throw new Error("could not create manual transaction");
          undo = { transactionId: Number(inserted.id) };
          break;
        }
        case "penny_create_rule": {
          const categoryId = Number(args.categoryId);
          const category = await tx.get<{ id: string }>(
            "SELECT id::text AS id FROM categories WHERE workspace_id = $1 AND id = $2",
            [workspaceId, categoryId],
          );
          if (!category) throw new Error("Unknown category");
          const rule = await tx.get<{ id: string }>(
            `INSERT INTO rules (workspace_id, field, op, value, category_id)
             VALUES ($1, $2, 'contains', $3, $4) RETURNING id::text AS id`,
            [
              workspaceId,
              args.field === "merchant" ? "merchant" : "account",
              String(args.value),
              categoryId,
            ],
          );
          undo = { ruleId: rule ? Number(rule.id) : null };
          break;
        }
        case "penny_add_note": {
          const transactionId = Number(args.transactionId);
          const previous = await tx.get<{ memo: string | null }>(
            "SELECT memo FROM transactions WHERE workspace_id = $1 AND id = $2",
            [workspaceId, transactionId],
          );
          if (!previous) throw new Error("transaction not found");
          await tx.query(
            `UPDATE transactions SET memo = $3, memo_source = 'user', updated_at = now()
             WHERE workspace_id = $1 AND id = $2`,
            [workspaceId, transactionId, String(args.note).slice(0, 500)],
          );
          undo = { transactionId, memo: previous.memo };
          break;
        }
        case "penny_add_tag": {
          const transactionId = Number(args.transactionId);
          const previous = await tx.all<{ tag: string }>(
            "SELECT tag FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2",
            [workspaceId, transactionId],
          );
          const tags = (Array.isArray(args.tags) ? args.tags : [])
            .map(normalizeTag)
            .filter((tag): tag is string => Boolean(tag));
          for (const tag of [...new Set([...previous.map((row) => row.tag), ...tags])]) {
            await tx.query(
              `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
               VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
              [workspaceId, transactionId, tag],
            );
          }
          undo = { transactionId, tags: previous.map((row) => row.tag) };
          break;
        }
        default:
          throw new Error("unknown tool");
      }
      await tx.query(
        `UPDATE mcp_drafts SET applied_at = now(), undo_json = $3::jsonb
         WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, id, undo == null ? null : JSON.stringify(undo)],
      );
      await tx.query("SELECT set_config('app.actor', 'mcp', true)");
      await audit(
        tx,
        workspaceId,
        `mcp.${draft.tool}`,
        "mcp_drafts",
        id,
        null,
        { tool: draft.tool, args, undo },
        "mcp",
      );
      const applied = await getDraftIn(tx, workspaceId, id);
      if (!applied) throw new Error("draft not found");
      return { ok: true as const, draft: applied };
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
