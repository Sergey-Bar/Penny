import "server-only";

import {
  addPipAgentRun,
  addPipFeedback,
  addPipMemory,
  addPipMessage,
  addPipToolCall,
  attachPipToolCalls,
  createPipThread,
  deletePipMemory,
  deletePipThread,
  exportPipData as exportPipDataRows,
  getPipThread,
  hasPipBriefingDelivery,
  hasPipConsent,
  latestPipBriefing,
  latestPipFeedback,
  listPipConsents,
  listPipMessages,
  listPipThreads,
  listPipWorkspaceIds,
  prunePipEvaluationsGlobal,
  prunePipRetention as prunePipRetentionRows,
  readPipMemory,
  savePipBriefing,
  savePipEvalRun,
  savePipEvalRunGlobal,
  setPipBriefingFeedback,
  setPipConsent,
  updatePipMemory,
  wipePipData as wipePipDataRows,
  type PipConsent,
  type PipMemoryRow,
  type PipMessage,
  type PipRole,
  type PipThread,
} from "@penny/db";
import { requireV3Database, v3Database } from "@/server/v3/db";
import type { PipBriefing, PipEvidence, PipLocale, PipToolCallView } from "@/lib/pip";
import * as legacy from "./repository-legacy";

export function createThread(input: {
  workspaceId: number;
  profileId: number | null;
  locale: PipLocale;
  title?: string;
}): Promise<PipThread> {
  if (!v3Database()) return Promise.resolve(legacy.createThread(input));
  const title = (
    input.title ??
    (input.locale === "he"
      ? "שיחה חדשה"
      : input.locale === "fr"
        ? "Nouvelle conversation"
        : input.locale === "ru"
          ? "Новый разговор"
          : "New conversation")
  ).slice(0, 120);
  return createPipThread(requireV3Database(), String(input.workspaceId), {
    profileId: input.profileId,
    locale: input.locale,
    title,
  });
}

export function getThread(workspaceId: number, threadId: number): Promise<PipThread | null> {
  if (!v3Database()) return Promise.resolve(legacy.getThread(workspaceId, threadId));
  return getPipThread(requireV3Database(), String(workspaceId), threadId);
}

export function listThreads(workspaceId: number, limit = 30): Promise<PipThread[]> {
  if (!v3Database()) return Promise.resolve(legacy.listThreads(workspaceId, limit));
  return listPipThreads(
    requireV3Database(),
    String(workspaceId),
    Math.min(100, Math.max(1, limit)),
  );
}

export function deleteThread(workspaceId: number, threadId: number): Promise<boolean> {
  if (!v3Database()) return Promise.resolve(legacy.deleteThread(workspaceId, threadId));
  return deletePipThread(requireV3Database(), String(workspaceId), threadId);
}

export function addMessage(input: {
  workspaceId: number;
  threadId: number;
  role: PipRole;
  content: string;
  evidence?: PipEvidence[];
  status?: "complete" | "failed" | "blocked";
  requestId?: string | null;
  provider?: string | null;
  model?: string | null;
  promptTokens?: number;
  completionTokens?: number;
  costMicros?: number;
}): Promise<PipMessage> {
  if (!v3Database()) return Promise.resolve(legacy.addMessage(input));
  return addPipMessage(requireV3Database(), String(input.workspaceId), {
    threadId: input.threadId,
    role: input.role,
    content: input.content.slice(0, 20_000),
    evidence: input.evidence ?? [],
    status: input.status ?? "complete",
    requestId: input.requestId ?? null,
    provider: input.provider ?? null,
    model: input.model ?? null,
    promptTokens: Math.max(0, Math.trunc(input.promptTokens ?? 0)),
    completionTokens: Math.max(0, Math.trunc(input.completionTokens ?? 0)),
    costMicros: Math.max(0, Math.trunc(input.costMicros ?? 0)),
  });
}

export function listMessages(
  workspaceId: number,
  threadId: number,
  limit = 60,
): Promise<PipMessage[]> {
  if (!v3Database()) return Promise.resolve(legacy.listMessages(workspaceId, threadId, limit));
  return listPipMessages(
    requireV3Database(),
    String(workspaceId),
    threadId,
    Math.min(200, Math.max(1, limit)),
  );
}

export function addToolCall(input: {
  workspaceId: number;
  threadId: number;
  messageId?: number | null;
  tool: string;
  riskTier: PipToolCallView["riskTier"];
  arguments: unknown;
  result?: unknown;
  evidenceId?: string | null;
  status: "ok" | "error" | "blocked";
  durationMs: number;
  errorCode?: string | null;
}): Promise<number> {
  if (!v3Database()) return Promise.resolve(legacy.addToolCall(input));
  return addPipToolCall(requireV3Database(), String(input.workspaceId), {
    threadId: input.threadId,
    messageId: input.messageId ?? null,
    tool: input.tool.slice(0, 80),
    riskTier: input.riskTier,
    arguments: input.arguments ?? {},
    result: input.result,
    evidenceId: input.evidenceId ?? null,
    status: input.status,
    durationMs: Math.max(0, Math.trunc(input.durationMs)),
    errorCode: input.errorCode ?? null,
  });
}

export async function attachToolCalls(messageId: number, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  if (!v3Database()) return legacy.attachToolCalls(messageId, ids);
  const client = requireV3Database();
  const workspaceIds = await listPipWorkspaceIds(client);
  for (const workspaceId of workspaceIds) {
    await attachPipToolCalls(client, workspaceId, messageId, ids);
  }
}

export function addFeedback(input: {
  workspaceId: number;
  threadId: number;
  messageId: number;
  helpful: boolean;
  reason?: string | null;
}): Promise<void> {
  if (!v3Database()) return Promise.resolve(legacy.addFeedback(input));
  return addPipFeedback(requireV3Database(), String(input.workspaceId), {
    threadId: input.threadId,
    messageId: input.messageId,
    helpful: input.helpful,
    reason: input.reason?.slice(0, 500) ?? null,
  });
}

export function latestFeedback(workspaceId: number, messageId: number): Promise<boolean | null> {
  if (!v3Database()) return Promise.resolve(legacy.latestFeedback(workspaceId, messageId));
  return latestPipFeedback(requireV3Database(), String(workspaceId), messageId);
}

export function listConsent(workspaceId: number): Promise<PipConsent[]> {
  if (!v3Database()) return Promise.resolve(legacy.listConsent(workspaceId));
  return listPipConsents(requireV3Database(), String(workspaceId));
}

export function setConsent(input: {
  workspaceId: number;
  provider: string;
  scopes: string[];
  granted: boolean;
}): Promise<void> {
  if (!v3Database()) return Promise.resolve(legacy.setConsent(input));
  return setPipConsent(requireV3Database(), String(input.workspaceId), {
    provider: input.provider.slice(0, 60),
    scopes: input.scopes.slice(0, 20),
    granted: input.granted,
  });
}

export function hasConsent(
  workspaceId: number,
  provider: string,
  requiredScope?: string | readonly string[],
): Promise<boolean> {
  if (!v3Database())
    return Promise.resolve(legacy.hasConsent(workspaceId, provider, requiredScope));
  return hasPipConsent(requireV3Database(), String(workspaceId), provider, requiredScope);
}

export interface MemoryRow {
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

function memoryRow(row: PipMemoryRow): MemoryRow {
  return {
    id: row.id,
    kind: row.kind,
    key: row.key,
    value: row.value,
    source: row.source,
    confidence: row.confidence,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function readMemory(
  workspaceId: number,
  profileId: number | null,
  kind?: string,
): Promise<MemoryRow[]> {
  if (!v3Database()) return Promise.resolve(legacy.readMemory(workspaceId, profileId, kind));
  const rows = await readPipMemory(requireV3Database(), String(workspaceId), profileId, kind);
  return rows.map(memoryRow);
}

export async function addMemory(input: {
  workspaceId: number;
  profileId: number | null;
  kind: string;
  key: string;
  value: unknown;
  source: "user" | "pip" | "import";
  confidence: number;
  expiresAt: string | null;
}): Promise<MemoryRow> {
  if (!v3Database()) return Promise.resolve(legacy.addMemory(input));
  const row = await addPipMemory(requireV3Database(), String(input.workspaceId), {
    profileId: input.profileId,
    kind: input.kind,
    key: input.key.slice(0, 80),
    value: input.value,
    source: input.source,
    confidence: input.confidence,
    expiresAt: input.expiresAt,
  });
  return memoryRow(row);
}

export async function updateMemory(input: {
  workspaceId: number;
  profileId: number | null;
  id: number;
  kind: string;
  key: string;
  value: unknown;
  expiresAt: string | null;
}): Promise<MemoryRow | null> {
  if (!v3Database()) return Promise.resolve(legacy.updateMemory(input));
  const row = await updatePipMemory(requireV3Database(), String(input.workspaceId), {
    profileId: input.profileId,
    id: input.id,
    kind: input.kind,
    key: input.key.slice(0, 80),
    value: input.value,
    expiresAt: input.expiresAt,
  });
  return row ? memoryRow(row) : null;
}

export function deleteMemory(
  workspaceId: number,
  profileId: number | null,
  id: number,
): Promise<boolean> {
  if (!v3Database()) return Promise.resolve(legacy.deleteMemory(workspaceId, profileId, id));
  return deletePipMemory(requireV3Database(), String(workspaceId), profileId, id);
}

export function addAgentRun(input: {
  workspaceId: number;
  threadId: number;
  requestId: string;
  provider: string | null;
  model: string | null;
  status: "ok" | "fallback" | "failed" | "blocked";
  steps: number;
  toolCallCount: number;
  promptTokens: number;
  completionTokens: number;
  costMicros: number;
  latencyMs: number;
  errorCode?: string | null;
}): Promise<void> {
  if (!v3Database()) return Promise.resolve(legacy.addAgentRun(input));
  return addPipAgentRun(requireV3Database(), String(input.workspaceId), {
    threadId: input.threadId,
    requestId: input.requestId,
    provider: input.provider,
    model: input.model,
    status: input.status,
    steps: input.steps,
    toolCallCount: input.toolCallCount,
    promptTokens: input.promptTokens,
    completionTokens: input.completionTokens,
    costMicros: input.costMicros,
    latencyMs: input.latencyMs,
    errorCode: input.errorCode ?? null,
  });
}

export function hasBriefingDelivery(
  workspaceId: number,
  asOf: string,
  channel: "in_app" | "telegram" | "email" | "push",
): Promise<boolean> {
  if (!v3Database()) return Promise.resolve(legacy.hasBriefingDelivery(workspaceId, asOf, channel));
  return hasPipBriefingDelivery(requireV3Database(), String(workspaceId), asOf, channel);
}

export function saveBriefing(input: {
  workspaceId: number;
  asOf: string;
  locale: PipLocale;
  briefing: PipBriefing;
  channel?: "in_app" | "telegram" | "email" | "push";
}): Promise<void> {
  if (!v3Database()) return Promise.resolve(legacy.saveBriefing(input));
  return savePipBriefing(requireV3Database(), String(input.workspaceId), {
    asOf: input.asOf,
    locale: input.locale,
    briefing: input.briefing,
    channel: input.channel,
  });
}

export function latestBriefing(
  workspaceId: number,
  locale: PipLocale = "he",
): Promise<PipBriefing | null> {
  if (!v3Database()) return Promise.resolve(legacy.latestBriefing(workspaceId, locale));
  return latestPipBriefing(requireV3Database(), String(workspaceId), locale);
}

export function setBriefingFeedback(input: {
  workspaceId: number;
  asOf: string;
  locale: PipLocale;
  feedback: "helpful" | "not_helpful" | "acted" | "dismissed";
}): Promise<void> {
  if (!v3Database()) return Promise.resolve(legacy.setBriefingFeedback(input));
  return setPipBriefingFeedback(requireV3Database(), String(input.workspaceId), {
    asOf: input.asOf,
    locale: input.locale,
    feedback: input.feedback,
  });
}

export async function saveEvalRun(input: {
  workspaceId: number | null;
  suite: string;
  total: number;
  passed: number;
  failed: number;
  payload: unknown;
}): Promise<void> {
  if (!v3Database()) return Promise.resolve(legacy.saveEvalRun(input));
  const client = requireV3Database();
  if (input.workspaceId == null) {
    await savePipEvalRunGlobal(client, {
      suite: input.suite,
      total: input.total,
      passed: input.passed,
      failed: input.failed,
      payload: input.payload,
    });
    return;
  }
  await savePipEvalRun(client, String(input.workspaceId), {
    suite: input.suite,
    total: input.total,
    passed: input.passed,
    failed: input.failed,
    payload: input.payload,
  });
}

export async function prunePipRetention(
  messageDays = 90,
  memoryDays = 730,
): Promise<{
  messages: number;
  memory: number;
  runs: number;
  briefings: number;
  evaluations: number;
}> {
  const client = v3Database();
  if (!client) return legacy.prunePipRetention(messageDays, memoryDays);
  const workspaceIds = await listPipWorkspaceIds(client);
  const totals = { messages: 0, memory: 0, runs: 0, briefings: 0, evaluations: 0 };
  for (const workspaceId of workspaceIds) {
    const counts = await prunePipRetentionRows(client, workspaceId, messageDays, memoryDays);
    totals.messages += counts.messages;
    totals.memory += counts.memory;
    totals.runs += counts.runs;
    totals.briefings += counts.briefings;
    totals.evaluations += counts.evaluations;
  }
  totals.evaluations += await prunePipEvaluationsGlobal(client);
  return totals;
}

export async function exportPipData(workspaceId: number): Promise<{
  threads: PipThread[];
  messages: PipMessage[];
  consents: PipConsent[];
  memory: MemoryRow[];
  briefings: PipBriefing[];
}> {
  if (!v3Database()) return legacy.exportPipData(workspaceId);
  const client = requireV3Database();
  const base = await exportPipDataRows(client, String(workspaceId));
  const messages: PipMessage[] = [];
  for (const thread of base.threads) {
    messages.push(...(await listMessages(workspaceId, thread.id, 200)));
  }
  const memory = await readMemory(workspaceId, null);
  return {
    threads: base.threads,
    messages,
    consents: base.consents,
    memory,
    briefings: base.briefings,
  };
}

export async function wipePipData(workspaceId: number): Promise<void> {
  if (!v3Database()) return legacy.wipePipData(workspaceId);
  await wipePipDataRows(requireV3Database(), String(workspaceId));
}
