import { afterAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/server/db";
import { setGlobalSetting } from "@/server/db/queries/settings";
import { createThread, setConsent } from "@/server/pip/repository";
import { AI_MODELS } from "@/server/ai/models";

const { completeAI } = vi.hoisted(() => ({ completeAI: vi.fn() }));

vi.mock("@/server/ai/ask", () => ({ completeAI }));

import { minimize, runPipAgent } from "@/server/pip/agent";

afterAll(() => {
  setGlobalSetting("ai_provider", "none");
  getDb().prepare("DELETE FROM pip_consents WHERE workspace_id = 1").run();
  closeDb();
});

describe("Pip provider gate", () => {
  it("rejects an answer with an invented amount and falls back", async () => {
    setGlobalSetting("ai_provider", "ollama");
    completeAI.mockResolvedValueOnce("You spent ₪9,999 on everything.");
    const thread = createThread({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      title: "Provider",
    });
    const reply = await runPipAgent({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      threadId: thread.id,
      question: "Why did my spending rise?",
      requestId: "provider-bad",
      history: [],
    });
    expect(reply.fallback).toBe(true);
    expect(reply.content).not.toContain("9,999");
    expect(reply.provider).toBeNull();
  });

  it("uses a verified provider answer and records the provider", async () => {
    setGlobalSetting("ai_provider", "ollama");
    completeAI.mockResolvedValueOnce("Your spending is ₪0 for the period.");
    const thread = createThread({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      title: "Provider ok",
    });
    const reply = await runPipAgent({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      threadId: thread.id,
      question: "Why did my spending rise?",
      requestId: "provider-ok",
      history: [],
    });
    expect(reply.fallback).toBe(false);
    expect(reply.provider).toBe("ollama");
    expect(reply.content).toContain("₪0");
  });

  it("uses OpenAI with the minimized_facts consent scope and records the model", async () => {
    setGlobalSetting("ai_provider", "openai");
    setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["minimized_facts"],
      granted: true,
    });
    completeAI.mockClear();
    completeAI.mockResolvedValueOnce("Your spending is ₪0 for the period.");
    const thread = createThread({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      title: "OpenAI",
    });
    const reply = await runPipAgent({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      threadId: thread.id,
      question: "Why did my spending rise?",
      requestId: "provider-openai",
      history: [],
    });
    expect(reply.fallback).toBe(false);
    expect(reply.provider).toBe("openai");
    expect(reply.model).toBe(AI_MODELS.openai);
  });

  it("records provider-reported token usage when the response exposes it", async () => {
    setGlobalSetting("ai_provider", "ollama");
    completeAI.mockImplementationOnce(async (...args: unknown[]) => {
      (
        args[4] as ((usage: { promptTokens: number; completionTokens: number }) => void) | undefined
      )?.({
        promptTokens: 123,
        completionTokens: 45,
      });
      return "Your spending is ₪0 for the period.";
    });
    const thread = createThread({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      title: "Provider usage",
    });
    const reply = await runPipAgent({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      threadId: thread.id,
      question: "Why did my spending rise?",
      requestId: "provider-usage",
      history: [],
    });
    expect(reply.usage).toEqual({ promptTokens: 123, completionTokens: 45, costMicros: 0 });
  });

  it("does not call a cloud provider without the minimized_facts consent scope", async () => {
    setGlobalSetting("ai_provider", "openai");
    setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["tool_results"],
      granted: true,
    });
    completeAI.mockClear();
    const thread = createThread({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      title: "No scope",
    });
    const reply = await runPipAgent({
      workspaceId: 1,
      profileId: null,
      locale: "en",
      threadId: thread.id,
      question: "Why did my spending rise?",
      requestId: "provider-no-scope",
      history: [],
    });
    expect(reply.fallback).toBe(true);
    expect(reply.provider).toBeNull();
    expect(completeAI).not.toHaveBeenCalled();
  });

  it("hides transfer names from a cloud prompt but keeps them local", () => {
    expect(minimize("העברה לדנה כהן", false)).toBe("העברה [name hidden]");
    expect(minimize("bit - Dana Cohen", false)).toBe("bit [name hidden]");
    expect(minimize("Supermarket", false)).toBe("Supermarket");
    expect(minimize("העברה לדנה כהן", true)).toBe("העברה לדנה כהן");
  });
});
