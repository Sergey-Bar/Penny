import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import { AI_MODELS } from "@/server/ai/models";

const mocks = vi.hoisted(() => ({
  provider: null as string | null,
  completeAI: vi.fn(),
}));

vi.mock("@/server/ai/ask", () => ({ completeAI: mocks.completeAI }));
vi.mock("@/server/lib/pip-mode", () => ({ pipProviderName: () => mocks.provider }));
vi.mock("@/server/db/queries/settings", () => ({ getGlobalSetting: () => null }));

import { minimize, runPipAgent } from "@/server/pip/agent";
import { createThread, setConsent } from "@/server/pip/repository";

let pg: TestDatabase;

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_provider");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Provider', 'provider') ON CONFLICT DO NOTHING",
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("Pip provider gate", () => {
  it("rejects an answer with an invented amount and falls back", async () => {
    mocks.provider = "ollama";
    mocks.completeAI.mockResolvedValueOnce("You spent ₪9,999 on everything.");
    const thread = await createThread({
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
    mocks.provider = "ollama";
    mocks.completeAI.mockResolvedValueOnce("Your spending is ₪0 for the period.");
    const thread = await createThread({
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
    mocks.provider = "openai";
    await setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["minimized_facts"],
      granted: true,
    });
    mocks.completeAI.mockClear();
    mocks.completeAI.mockResolvedValueOnce("Your spending is ₪0 for the period.");
    const thread = await createThread({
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
    mocks.provider = "ollama";
    mocks.completeAI.mockImplementationOnce(async (...args: unknown[]) => {
      (
        args[4] as ((usage: { promptTokens: number; completionTokens: number }) => void) | undefined
      )?.({
        promptTokens: 123,
        completionTokens: 45,
      });
      return "Your spending is ₪0 for the period.";
    });
    const thread = await createThread({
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
    mocks.provider = "openai";
    await setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["tool_results"],
      granted: true,
    });
    mocks.completeAI.mockClear();
    const thread = await createThread({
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
    expect(mocks.completeAI).not.toHaveBeenCalled();
  });

  it("hides transfer names from a cloud prompt but keeps them local", () => {
    expect(minimize("העברה לדנה כהן", false)).toBe("העברה [name hidden]");
    expect(minimize("bit - Dana Cohen", false)).toBe("bit [name hidden]");
    expect(minimize("Supermarket", false)).toBe("Supermarket");
    expect(minimize("העברה לדנה כהן", true)).toBe("העברה לדנה כהן");
  });
});
