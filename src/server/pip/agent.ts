import "server-only";

import { completeAI, type AIUsage } from "@/server/ai/ask";
import { AI_MODELS } from "@/server/ai/models";
import { hideTransferNames } from "@/server/ai/prompts";
import { redact } from "@/server/lib/redact";
import { getGlobalSetting } from "@/server/db/queries/settings";
import { logError, logEvent } from "@/server/lib/log";
import { israelToday } from "@/server/lib/date-utils";
import { recordMetric } from "@/server/observability/metrics";
import { hasConsent } from "./repository";
import { pipProviderName } from "@/server/lib/pip-mode";
import { categoriesFact, currentBudgetPeriod, previousBudgetPeriod } from "./facts";
import { planTools } from "./planner";
import { runTool } from "./tools";
import { buildDeterministicAnswer } from "./answers";
import { verifyNumbers } from "./verifier";
import { addAgentRun, addMessage, addToolCall, attachToolCalls } from "./repository";
import type { PipEvidence, PipLocale, PipReply, PipStreamEvent, PipToolResult } from "@/lib/pip";

interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface PipAgentInput {
  workspaceId: number;
  profileId: number | null;
  locale: PipLocale;
  threadId: number;
  question: string;
  requestId: string;
  history: HistoryMessage[];
  signal?: AbortSignal;
  onEvent?: (event: PipStreamEvent) => void;
}

function modelName(provider: string | null): string | null {
  if (provider === "ollama") return getGlobalSetting("ai_ollama_model") ?? "llama3.1";
  if (provider === "claude") return AI_MODELS.claude;
  if (provider === "openai") return AI_MODELS.openai;
  return provider;
}

function usageOf(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/** A cloud model never sees a merchant/payee name from a transfer; a local one may. */
export function minimize(value: unknown, local = pipProviderName() === "ollama"): unknown {
  if (value == null) return value;
  if (typeof value === "string") {
    const safe = local ? redact(value) : hideTransferNames(redact(value));
    return safe.length > 240 ? `${safe.slice(0, 240)}…` : safe;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.slice(0, 8).map((item) => minimize(item, local));
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(
          ([key]) =>
            !/^(id|address|account|sourceIds|arguments|description|errorMessage)$/i.test(key),
        )
        .map(([key, item]) => [key, minimize(item, local)]),
    );
  }
  return null;
}

function providerFacts(results: PipToolResult[]): string {
  const local = pipProviderName() === "ollama";
  return JSON.stringify(
    results.map((result) => ({
      tool: result.tool,
      summary: result.summary,
      facts: minimize(result.data, local),
    })),
  ).slice(0, 12_000);
}

async function canUseProvider(workspaceId: number): Promise<boolean> {
  const provider = pipProviderName();
  if (!provider) return false;
  if (provider === "ollama") return true;
  return await hasConsent(workspaceId, provider, ["minimized_facts"]);
}

function providerAnswer(
  input: PipAgentInput,
  results: PipToolResult[],
): Promise<{ text: string; usage: AIUsage | null } | null> {
  const provider = pipProviderName();
  if (!provider) return Promise.resolve(null);
  const system =
    input.locale === "he"
      ? "אתה פיפ, העוזר הפיננסי של המשק בית. השתמש רק בעובדות שסופקו. אל תמציא מספרים, תשואות, מסים או המלצות. ענה בעברית, בשתיים עד שלוש משפטים קצרים ורגועים. אם העובדות לא מספיקות, אמור זאת בפשטות. אל תיתן ייעוץ השקעות, מס או ביטוח."
      : input.locale === "fr"
        ? "Vous êtes Pip, l’assistant financier du foyer. Utilisez uniquement les faits fournis. N’inventez jamais de chiffres, de rendements, de règles fiscales ni de recommandations. Répondez en français, en deux ou trois phrases courtes et calmes. Si les faits sont insuffisants, dites-le simplement. Ne donnez pas de conseils en matière d’investissement, de fiscalité ou d’assurance."
        : input.locale === "ru"
          ? "Ты Pip, финансовый помощник домохозяйства. Используй только предоставленные факты. Никогда не выдумывай цифры, доходность, налоговые правила или рекомендации. Отвечай по-русски, двумя-тремя короткими спокойными предложениями, обращайся к пользователю на «вы». Если фактов недостаточно, скажи об этом прямо. Не давай инвестиционных, налоговых или страховых советов."
          : "You are Pip, the household finance assistant. Use only the supplied facts. Never invent numbers, returns, tax rules or recommendations. Answer in English, in two or three short, calm sentences. If the facts are insufficient, say so plainly. Do not give investment, tax or insurance advice.";
  const user = `${input.locale === "he" ? "שאלה" : input.locale === "fr" ? "Question" : input.locale === "ru" ? "Вопрос" : "Question"}: ${input.question}\n${input.locale === "he" ? "עובדות" : input.locale === "fr" ? "Faits" : input.locale === "ru" ? "Факты" : "Facts"}: ${providerFacts(results)}`;
  let usage: AIUsage | null = null;
  return completeAI(system, user, 500, undefined, (reported) => {
    usage = reported;
  })
    .then((text) => (text ? { text, usage } : null))
    .catch((error) => {
      logError("pip/provider", error, { provider });
      return null;
    });
}

function emitText(input: PipAgentInput, text: string): void {
  const chunks = text.match(/.{1,80}(?:\s|$)/gu) ?? [text];
  for (const chunk of chunks) input.onEvent?.({ type: "token", text: chunk });
}

export async function runPipAgent(input: PipAgentInput): Promise<PipReply> {
  const started = Date.now();
  const provider = pipProviderName();
  const model = modelName(provider);
  const today = israelToday();
  const [categories, currentPeriod, previousPeriod] = await Promise.all([
    categoriesFact(input.workspaceId),
    currentBudgetPeriod(input.workspaceId, today),
    previousBudgetPeriod(input.workspaceId, today),
  ]);
  const categoryNames = categories.categories.map((category) => category.name);
  const plans = planTools({
    workspaceId: input.workspaceId,
    question: input.question,
    locale: input.locale,
    today,
    history: input.history,
    categoryNames,
    currentPeriod,
    previousPeriod,
  });
  const results: PipToolResult[] = [];
  const toolCallIds: number[] = [];
  const toolViews: PipReply["toolCalls"] = [];
  for (const plan of plans) {
    if (input.signal?.aborted) break;
    const toolStarted = Date.now();
    try {
      const result = await runTool(
        plan.name,
        {
          workspaceId: input.workspaceId,
          profileId: input.profileId,
          locale: input.locale,
          today: israelToday(),
        },
        plan.args,
      );
      results.push(result);
      const id = await addToolCall({
        workspaceId: input.workspaceId,
        threadId: input.threadId,
        tool: result.tool,
        riskTier: result.riskTier,
        arguments: plan.args,
        result: result.data,
        evidenceId: result.evidence.id,
        status: "ok",
        durationMs: Date.now() - toolStarted,
      });
      toolCallIds.push(id);
      toolViews.push({
        id,
        tool: result.tool,
        riskTier: result.riskTier,
        status: "ok",
        evidenceId: result.evidence.id,
        durationMs: Date.now() - toolStarted,
        arguments: plan.args,
      });
      input.onEvent?.({
        type: "tool",
        tool: result.tool,
        summary: result.summary,
        evidence: result.evidence,
      });
      recordMetric("pip_tool_calls_total", { tool: result.tool, status: "ok" });
    } catch (error) {
      const code =
        (error as { code?: unknown } | null)?.code &&
        typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "tool_error";
      const id = await addToolCall({
        workspaceId: input.workspaceId,
        threadId: input.threadId,
        tool: plan.name,
        riskTier: "read",
        arguments: plan.args,
        status: "error",
        durationMs: Date.now() - toolStarted,
        errorCode: code,
      });
      toolCallIds.push(id);
      toolViews.push({
        id,
        tool: plan.name,
        riskTier: "read",
        status: "error",
        evidenceId: null,
        durationMs: Date.now() - toolStarted,
        arguments: plan.args,
      });
      recordMetric("pip_tool_calls_total", { tool: plan.name, status: "error" });
      logEvent("pip.tool_failed", { tool: plan.name, code });
    }
  }
  const deterministic = buildDeterministicAnswer({ locale: input.locale, results });
  let answer = deterministic;
  let usedProvider = false;
  let usage: AIUsage | null = null;
  if ((await canUseProvider(input.workspaceId)) && results.length > 0 && !input.signal?.aborted) {
    const candidate = await providerAnswer(input, results);
    if (candidate) {
      usage = candidate.usage;
      const verification = verifyNumbers(candidate.text, results);
      if (verification.ok) {
        answer = candidate.text;
        usedProvider = true;
      } else {
        logEvent("pip.verifier_rejected", {
          provider: provider ?? "unknown",
          unsupported: verification.unsupported.join(","),
        });
      }
    }
  }
  const evidence: PipEvidence[] = results.map((result) => result.evidence);
  const message = await addMessage({
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    role: "assistant",
    content: answer,
    evidence,
    status: "complete",
    requestId: input.requestId,
    provider: usedProvider ? provider : null,
    model: usedProvider ? model : null,
    promptTokens:
      usage?.promptTokens ?? (usedProvider ? usageOf(input.question + providerFacts(results)) : 0),
    completionTokens: usage?.completionTokens ?? (usedProvider ? usageOf(answer) : 0),
    costMicros: 0,
  });
  await attachToolCalls(message.id, toolCallIds);
  const finalViews = toolViews.map((view) => ({ ...view }));
  await addAgentRun({
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    requestId: input.requestId,
    provider: usedProvider ? provider : null,
    model: usedProvider ? model : null,
    status: usedProvider ? "ok" : results.length ? "fallback" : "failed",
    steps: plans.length,
    toolCallCount: results.length,
    promptTokens:
      usage?.promptTokens ?? (usedProvider ? usageOf(input.question + providerFacts(results)) : 0),
    completionTokens: usage?.completionTokens ?? (usedProvider ? usageOf(answer) : 0),
    costMicros: 0,
    latencyMs: Date.now() - started,
    errorCode: results.length ? null : "no_tools_succeeded",
  });
  recordMetric("pip_agent_runs_total", {
    status: usedProvider ? "ok" : results.length ? "fallback" : "failed",
    provider: provider ?? "none",
  });
  recordMetric("pip_agent_latency_ms", { provider: provider ?? "none" }, 1, Date.now() - started);
  input.onEvent?.({ type: "evidence", evidence });
  emitText(input, answer);
  const reply: PipReply = {
    threadId: input.threadId,
    messageId: message.id,
    content: answer,
    evidence,
    toolCalls: finalViews,
    provider: usedProvider ? provider : null,
    model: usedProvider ? model : null,
    fallback: !usedProvider,
    usage: {
      promptTokens:
        usage?.promptTokens ??
        (usedProvider ? usageOf(input.question + providerFacts(results)) : 0),
      completionTokens: usage?.completionTokens ?? (usedProvider ? usageOf(answer) : 0),
      costMicros: 0,
    },
  };
  input.onEvent?.({ type: "done", reply });
  return reply;
}
