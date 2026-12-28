import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipLocale, PipToolResult } from "@/lib/pip";
import { AI_MODELS } from "@/server/ai/models";

const mocks = vi.hoisted(() => ({
  state: {
    provider: "ollama" as string | null,
    setting: null as string | null,
    plans: [] as { name: string; args: Record<string, unknown> }[],
    runToolResult: null as unknown,
    runToolError: null as unknown,
    hasError: false,
    completeAI: vi.fn(),
    runTool: vi.fn(),
    planTools: vi.fn(),
    verifyNumbers: vi.fn(),
    hasConsent: vi.fn(),
    addToolCall: vi.fn(),
    addMessage: vi.fn(),
    attachToolCalls: vi.fn(),
    addAgentRun: vi.fn(),
    categoriesFact: vi.fn(),
    currentBudgetPeriod: vi.fn(),
    previousBudgetPeriod: vi.fn(),
    buildDeterministicAnswer: vi.fn(),
    hideTransferNames: vi.fn((value: string) => `hidden:${value}`),
    redact: vi.fn((value: string) => value.replace(/secret/g, "[redacted]")),
    logError: vi.fn(),
    logEvent: vi.fn(),
    recordMetric: vi.fn(),
    israelToday: vi.fn(() => "2026-11-27"),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/ai/ask", () => ({ completeAI: mocks.state.completeAI }));
vi.mock("@/server/ai/prompts", () => ({ hideTransferNames: mocks.state.hideTransferNames }));
vi.mock("@/server/lib/redact", () => ({ redact: mocks.state.redact }));
vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: () => mocks.state.setting,
}));
vi.mock("@/server/lib/log", () => ({
  logError: mocks.state.logError,
  logEvent: mocks.state.logEvent,
}));
vi.mock("@/server/lib/date-utils", () => ({ israelToday: mocks.state.israelToday }));
vi.mock("@/server/observability/metrics", () => ({ recordMetric: mocks.state.recordMetric }));
vi.mock("@/server/lib/pip-mode", () => ({ pipProviderName: () => mocks.state.provider }));
vi.mock("@/server/pip/repository", () => ({
  hasConsent: mocks.state.hasConsent,
  addToolCall: mocks.state.addToolCall,
  addMessage: mocks.state.addMessage,
  attachToolCalls: mocks.state.attachToolCalls,
  addAgentRun: mocks.state.addAgentRun,
}));
vi.mock("@/server/pip/facts", () => ({
  categoriesFact: mocks.state.categoriesFact,
  currentBudgetPeriod: mocks.state.currentBudgetPeriod,
  previousBudgetPeriod: mocks.state.previousBudgetPeriod,
}));
vi.mock("@/server/pip/planner", () => ({ planTools: mocks.state.planTools }));
vi.mock("@/server/pip/tools", () => ({ runTool: mocks.state.runTool }));
vi.mock("@/server/pip/answers", () => ({
  buildDeterministicAnswer: mocks.state.buildDeterministicAnswer,
}));
vi.mock("@/server/pip/verifier", () => ({ verifyNumbers: mocks.state.verifyNumbers }));

import { minimize, runPipAgent } from "@/server/pip/agent";

const AS_OF = "2026-11-27T00:00:00.000Z";
const successResult: PipToolResult = {
  tool: "accounts.list",
  riskTier: "read",
  asOf: AS_OF,
  summary: "ok",
  evidence: { id: "ev:1", kind: "accounts.list", label: "ok", asOf: AS_OF },
  data: { asOf: AS_OF, totalBank: { formatted: "ILS 1" } },
};

const input = (overrides: Record<string, unknown> = {}) => ({
  workspaceId: 1,
  profileId: null,
  locale: "en" as PipLocale,
  threadId: 1,
  question: "How am I doing?",
  requestId: "req-1",
  history: [],
  ...overrides,
});

let toolCallId = 0;

beforeEach(() => {
  vi.clearAllMocks();
  toolCallId = 0;
  mocks.state.provider = "ollama";
  mocks.state.setting = null;
  mocks.state.plans = [];
  mocks.state.runToolResult = successResult;
  mocks.state.hasError = false;
  mocks.state.completeAI.mockReset();
  mocks.state.completeAI.mockResolvedValue("Verified answer");
  mocks.state.runTool.mockReset();
  mocks.state.runTool.mockImplementation(async (name: string) => {
    if (mocks.state.hasError) throw mocks.state.runToolError;
    return { ...successResult, tool: name };
  });
  mocks.state.planTools.mockReset();
  mocks.state.planTools.mockImplementation(() => mocks.state.plans);
  mocks.state.verifyNumbers.mockReset();
  mocks.state.verifyNumbers.mockReturnValue({ ok: true, unsupported: [] });
  mocks.state.hasConsent.mockReset();
  mocks.state.hasConsent.mockResolvedValue(false);
  mocks.state.addToolCall.mockReset();
  mocks.state.addToolCall.mockImplementation(async () => ++toolCallId);
  mocks.state.addMessage.mockReset();
  mocks.state.addMessage.mockResolvedValue({ id: 10 });
  mocks.state.attachToolCalls.mockReset();
  mocks.state.attachToolCalls.mockResolvedValue(undefined);
  mocks.state.addAgentRun.mockReset();
  mocks.state.addAgentRun.mockResolvedValue(undefined);
  mocks.state.categoriesFact.mockReset();
  mocks.state.categoriesFact.mockResolvedValue({ categories: [{ name: "Food" }] });
  mocks.state.currentBudgetPeriod.mockReset();
  mocks.state.currentBudgetPeriod.mockResolvedValue({
    from: "2026-11-01",
    to: "2026-11-30",
    label: "2026-11",
  });
  mocks.state.previousBudgetPeriod.mockReset();
  mocks.state.previousBudgetPeriod.mockResolvedValue({
    from: "2026-10-01",
    to: "2026-10-31",
    label: "2026-10",
  });
  mocks.state.buildDeterministicAnswer.mockReset();
  mocks.state.buildDeterministicAnswer.mockReturnValue("deterministic answer");
  mocks.state.hideTransferNames.mockClear();
  mocks.state.redact.mockClear();
  mocks.state.logError.mockReset();
  mocks.state.logEvent.mockReset();
  mocks.state.recordMetric.mockReset();
  mocks.state.israelToday.mockReturnValue("2026-11-27");
});

describe("minimize", () => {
  it("handles null, primitives and strings for local and cloud providers", () => {
    expect(minimize(null, true)).toBeNull();
    expect(minimize(undefined, false)).toBeUndefined();
    expect(minimize(42, true)).toBe(42);
    expect(minimize(true, false)).toBe(true);
    expect(minimize("short secret", true)).toBe("short [redacted]");
    expect(minimize("short secret", false)).toBe("hidden:short [redacted]");

    mocks.state.provider = "ollama";
    expect(minimize("default local")).toBe("default local");
    mocks.state.provider = "openai";
    expect(minimize("default cloud")).toBe("hidden:default cloud");

    expect(minimize("x".repeat(300), true)).toBe(`${"x".repeat(240)}\u2026`);
    expect(minimize("x".repeat(240), true)).toBe("x".repeat(240));
  });

  it("handles arrays, objects, filtered keys and unsupported values", () => {
    const long = Array.from({ length: 12 }, (_, i) => `v${i}`);
    expect(minimize(long, true)).toEqual(long.slice(0, 8));
    expect(
      minimize(
        {
          id: 1,
          Address: "somewhere",
          account: "123",
          sourceIds: ["a"],
          arguments: {},
          description: "text",
          errorMessage: "err",
          keep: "ok",
          nested: { id: 2, value: 3 },
          nil: null,
        },
        true,
      ),
    ).toEqual({
      keep: "ok",
      nested: { value: 3 },
      nil: null,
    });
    expect(minimize(() => 1, true)).toBeNull();
    expect(minimize(Symbol("x"), true)).toBeNull();
  });
});

describe("runPipAgent provider model selection and locales", () => {
  it("selects the model for every provider", async () => {
    const cases: { provider: string; setting: string | null; model: string }[] = [
      { provider: "ollama", setting: null, model: "llama3.1" },
      { provider: "ollama", setting: "custom-local", model: "custom-local" },
      { provider: "claude", setting: null, model: AI_MODELS.claude },
      { provider: "openai", setting: null, model: AI_MODELS.openai },
      { provider: "other", setting: null, model: "other" },
    ];
    for (const entry of cases) {
      mocks.state.provider = entry.provider;
      mocks.state.setting = entry.setting;
      mocks.state.hasConsent.mockResolvedValue(true);
      mocks.state.plans = [{ name: "accounts.list", args: {} }];
      const reply = await runPipAgent(input());
      expect(reply.provider).toBe(entry.provider);
      expect(reply.model).toBe(entry.model);
      expect(mocks.state.addAgentRun).toHaveBeenLastCalledWith(
        expect.objectContaining({ provider: entry.provider, model: entry.model, status: "ok" }),
      );
    }
  });

  it("answers in every locale and emits stream events", async () => {
    mocks.state.plans = [{ name: "accounts.list", args: {} }];
    for (const locale of ["en", "he", "fr", "ru"] as const) {
      const events: unknown[] = [];
      const reply = await runPipAgent(
        input({ locale, onEvent: (event: unknown) => events.push(event) }),
      );
      expect(reply.content).toBe("Verified answer");
      expect(reply.fallback).toBe(false);
      expect(events.some((event) => (event as { type: string }).type === "token")).toBe(true);
      expect(events.some((event) => (event as { type: string }).type === "tool")).toBe(true);
      expect(events.some((event) => (event as { type: string }).type === "evidence")).toBe(true);
      expect(events.some((event) => (event as { type: string }).type === "done")).toBe(true);
      const [system, user] = mocks.state.completeAI.mock.calls.at(-1) as [string, string];
      expect(system.length).toBeGreaterThan(0);
      expect(user.length).toBeGreaterThan(0);
    }
  });

  it("records provider-reported usage and computes fallback usage", async () => {
    mocks.state.plans = [{ name: "accounts.list", args: {} }];
    mocks.state.completeAI.mockImplementationOnce(async (...args: unknown[]) => {
      (
        args[4] as ((usage: { promptTokens: number; completionTokens: number }) => void) | undefined
      )?.({ promptTokens: 11, completionTokens: 7 });
      return "Verified answer";
    });
    const reported = await runPipAgent(input());
    expect(reported.usage.promptTokens).toBe(11);
    expect(reported.usage.completionTokens).toBe(7);

    mocks.state.completeAI.mockResolvedValueOnce("Verified answer");
    const computed = await runPipAgent(input());
    expect(computed.usage.promptTokens).toBeGreaterThan(0);
    expect(computed.usage.completionTokens).toBeGreaterThan(0);
  });

  it("falls back when the provider is missing, not consented, empty, rejects or is rejected", async () => {
    mocks.state.plans = [{ name: "accounts.list", args: {} }];

    mocks.state.provider = null;
    const none = await runPipAgent(input());
    expect(none.fallback).toBe(true);
    expect(mocks.state.completeAI).not.toHaveBeenCalled();

    mocks.state.provider = "openai";
    mocks.state.hasConsent.mockResolvedValue(false);
    const unconsented = await runPipAgent(input());
    expect(unconsented.fallback).toBe(true);
    expect(mocks.state.completeAI).not.toHaveBeenCalled();

    mocks.state.provider = "ollama";
    mocks.state.completeAI.mockResolvedValueOnce("");
    const empty = await runPipAgent(input());
    expect(empty.fallback).toBe(true);

    mocks.state.completeAI.mockRejectedValueOnce(new Error("boom"));
    const failed = await runPipAgent(input());
    expect(failed.fallback).toBe(true);
    expect(mocks.state.logError).toHaveBeenCalledWith(
      "pip/provider",
      expect.any(Error),
      expect.objectContaining({ provider: "ollama" }),
    );

    mocks.state.completeAI.mockResolvedValueOnce("Invented 999");
    mocks.state.verifyNumbers.mockReturnValueOnce({ ok: false, unsupported: ["999"] });
    const rejected = await runPipAgent(input());
    expect(rejected.fallback).toBe(true);
    expect(rejected.content).toBe("deterministic answer");
    expect(mocks.state.logEvent).toHaveBeenCalledWith(
      "pip.verifier_rejected",
      expect.objectContaining({ provider: "ollama", unsupported: "999" }),
    );
  });

  it("handles a provider that disappears between gate and answer", async () => {
    mocks.state.plans = [{ name: "accounts.list", args: {} }];
    let calls = 0;
    const sequence = ["ollama", "ollama", null];
    Object.defineProperty(mocks.state, "provider", {
      configurable: true,
      get: () => sequence[calls++] ?? null,
    });
    const reply = await runPipAgent(input());
    expect(reply.fallback).toBe(true);
    expect(mocks.state.completeAI).not.toHaveBeenCalled();
    Object.defineProperty(mocks.state, "provider", {
      configurable: true,
      writable: true,
      value: "ollama",
    });
  });

  it("handles aborted input, tool errors and empty determinstic text", async () => {
    const controller = new AbortController();
    controller.abort();
    mocks.state.plans = [{ name: "accounts.list", args: {} }];
    const aborted = await runPipAgent(input({ signal: controller.signal }));
    expect(aborted.fallback).toBe(true);
    expect(mocks.state.runTool).not.toHaveBeenCalled();
    expect(mocks.state.addAgentRun).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "failed", errorCode: "no_tools_succeeded" }),
    );
    expect(mocks.state.recordMetric).toHaveBeenCalledWith("pip_agent_runs_total", {
      status: "failed",
      provider: "ollama",
    });

    mocks.state.plans = [
      { name: "bad.code", args: {} },
      { name: "plain.error", args: {} },
      { name: "numeric.code", args: {} },
      { name: "null.error", args: {} },
      { name: "accounts.list", args: {} },
    ];
    mocks.state.runTool.mockImplementation(async (name: string) => {
      if (name === "bad.code")
        throw Object.assign(new Error("bad"), { code: "bad_tool_arguments" });
      if (name === "plain.error") throw new Error("plain");
      if (name === "numeric.code") throw { code: 123 };
      if (name === "null.error") throw null;
      return { ...successResult, tool: name };
    });
    const events: unknown[] = [];
    const mixed = await runPipAgent(input({ onEvent: (event: unknown) => events.push(event) }));
    expect(mixed.toolCalls).toHaveLength(5);
    expect(mixed.toolCalls.filter((entry) => entry.status === "error")).toHaveLength(4);
    expect(mixed.fallback).toBe(false);
    expect(mocks.state.logEvent).toHaveBeenCalledWith("pip.tool_failed", {
      tool: "bad.code",
      code: "bad_tool_arguments",
    });
    expect(mocks.state.logEvent).toHaveBeenCalledWith("pip.tool_failed", {
      tool: "plain.error",
      code: "tool_error",
    });
    expect(mocks.state.logEvent).toHaveBeenCalledWith("pip.tool_failed", {
      tool: "numeric.code",
      code: "tool_error",
    });
    expect(mocks.state.logEvent).toHaveBeenCalledWith("pip.tool_failed", {
      tool: "null.error",
      code: "tool_error",
    });

    mocks.state.plans = [];
    mocks.state.buildDeterministicAnswer.mockReturnValue("");
    const eventsEmpty: unknown[] = [];
    await runPipAgent(input({ onEvent: (event: unknown) => eventsEmpty.push(event) }));
    expect(
      eventsEmpty.some(
        (event) =>
          (event as { type: string; text?: string }).type === "token" &&
          (event as { text?: string }).text === "",
      ),
    ).toBe(true);

    mocks.state.buildDeterministicAnswer.mockReturnValue("deterministic answer");
    const noEvents = await runPipAgent(input());
    expect(noEvents.content).toBe("deterministic answer");
  });
});
