import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let repo: typeof import("@/server/pip/repository");
let profileId: number;

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_repo");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Repo', 'repo') ON CONFLICT DO NOTHING",
  );
  const profile = await pg.owner.get<{ id: number }>(
    "INSERT INTO profiles (workspace_id, name) VALUES (1, 'Repo Tester') RETURNING id::int AS id",
  );
  profileId = profile!.id;
  repo = await import("@/server/pip/repository");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const thread = (locale: "he" | "en" = "en", title?: string) =>
  repo.createThread({ workspaceId: 1, profileId: null, locale, title });

const rawMessage = async (threadId: number, evidenceJson: string) => {
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO pip_messages (thread_id, workspace_id, role, content, evidence_json)
     VALUES ($1, 1, 'assistant', 'x', $2::jsonb) RETURNING id::int AS id`,
    [threadId, evidenceJson],
  );
  return row!.id;
};

const rawTool = async (
  threadId: number,
  messageId: number | null,
  argumentsJson: string,
  tool = "cash.toPayday",
) => {
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO pip_tool_calls (thread_id, message_id, workspace_id, tool_name, risk_tier, arguments_json, status)
     VALUES ($1, $2, 1, $3, 'read', $4::jsonb, 'ok') RETURNING id::int AS id`,
    [threadId, messageId, tool, argumentsJson],
  );
  return row!.id;
};

describe("Pip repository parsing and thread branches", () => {
  it("degrades corrupt evidence and tool arguments to empty values", async () => {
    const t = await thread();
    const corruptEvidence = await rawMessage(t.id, JSON.stringify("not-json"));
    const objectEvidence = await rawMessage(t.id, "{}");
    const plain = await rawMessage(t.id, "[]");
    await rawTool(t.id, corruptEvidence, JSON.stringify("not-json"));
    await rawTool(t.id, objectEvidence, "null");
    await rawTool(t.id, null, "{}", "unattached");

    const messages = await repo.listMessages(1, t.id);
    expect(messages.find((m) => m.id === corruptEvidence)?.evidence).toEqual([]);
    expect(messages.find((m) => m.id === objectEvidence)?.evidence).toEqual([]);
    expect(messages.find((m) => m.id === plain)?.toolCalls).toEqual([]);
    expect(messages.find((m) => m.id === corruptEvidence)?.toolCalls[0]?.arguments).toEqual({});
    expect(messages.find((m) => m.id === objectEvidence)?.toolCalls[0]?.arguments).toEqual({});
  });

  it("uses locale titles, hides deleted threads and reports missing deletes", async () => {
    expect((await thread("en")).title).toBe("New conversation");
    expect((await thread("he")).title).toBe("שיחה חדשה");
    expect((await thread("en", "Explicit")).title).toBe("Explicit");

    expect(await repo.getThread(1, 999999)).toBeNull();
    const removed = await thread();
    await pg.owner.query("UPDATE pip_threads SET status = 'deleted' WHERE id = $1", [removed.id]);
    expect(await repo.getThread(1, removed.id)).toBeNull();

    expect(await repo.deleteThread(1, 999999)).toBe(false);
    expect(await repo.deleteThread(1, removed.id)).toBe(true);
  });

  it("stores message status, unattached tool calls and empty attachment lists", async () => {
    const t = await thread();
    const message = await repo.addMessage({
      workspaceId: 1,
      threadId: t.id,
      role: "assistant",
      content: "answer",
      status: "failed",
    });
    expect(message.id).toBeGreaterThan(0);

    const toolId = await repo.addToolCall({
      workspaceId: 1,
      threadId: t.id,
      messageId: null,
      tool: "cash.toPayday",
      riskTier: "read",
      arguments: null,
      result: undefined,
      status: "error",
      durationMs: -5,
    });
    await repo.attachToolCalls(message.id, []);
    expect(
      (await repo.listMessages(1, t.id)).find((row) => row.id === message.id)?.toolCalls,
    ).toEqual([]);

    await repo.attachToolCalls(message.id, [toolId]);
    const call = (await repo.listMessages(1, t.id)).find((row) => row.id === message.id)
      ?.toolCalls[0];
    expect(call).toMatchObject({
      tool: "cash.toPayday",
      evidenceId: null,
      durationMs: 0,
      arguments: {},
    });
  });
});

describe("Pip repository feedback and consent branches", () => {
  it("records helpful and unhelpful feedback with missing lookups", async () => {
    const t = await thread();
    const message = await repo.addMessage({
      workspaceId: 1,
      threadId: t.id,
      role: "assistant",
      content: "answer",
    });
    await repo.addFeedback({
      workspaceId: 1,
      threadId: t.id,
      messageId: message.id,
      helpful: false,
    });
    expect(await repo.latestFeedback(1, message.id)).toBe(false);
    expect(await repo.latestFeedback(1, 999999)).toBeNull();
  });

  it("handles malformed consent scopes and every required-scope shape", async () => {
    await repo.setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["minimized_facts", "tool_results"],
      granted: false,
    });
    expect(
      await repo.hasConsent(1, "openai", "minimized_facts"),
      "a denied consent grants nothing",
    ).toBe(false);

    await repo.setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["minimized_facts", "tool_results"],
      granted: true,
    });
    expect(await repo.hasConsent(1, "openai")).toBe(true);
    expect(await repo.hasConsent(1, "openai", "minimized_facts")).toBe(true);
    expect(await repo.hasConsent(1, "openai", ["minimized_facts", "tool_results"])).toBe(true);
    expect(await repo.hasConsent(1, "openai", ["minimized_facts", "missing"])).toBe(false);
    expect(await repo.hasConsent(1, "missing")).toBe(false);

    await pg.owner.query(
      "UPDATE pip_consents SET scopes_json = $1::jsonb WHERE workspace_id = 1 AND provider = 'openai'",
      [JSON.stringify("not-json")],
    );
    expect((await repo.listConsent(1)).find((row) => row.provider === "openai")?.scopes).toEqual(
      [],
    );

    await pg.owner.query(
      "UPDATE pip_consents SET scopes_json = $1::jsonb WHERE workspace_id = 1 AND provider = 'openai'",
      [JSON.stringify({ a: 1 })],
    );
    expect((await repo.listConsent(1)).find((row) => row.provider === "openai")?.scopes).toEqual(
      [],
    );

    await pg.owner.query(
      "UPDATE pip_consents SET scopes_json = $1::jsonb WHERE workspace_id = 1 AND provider = 'openai'",
      [JSON.stringify([1, "kept", null])],
    );
    expect((await repo.listConsent(1)).find((row) => row.provider === "openai")?.scopes).toEqual([
      "kept",
    ]);
  });
});

describe("Pip repository memory branches", () => {
  it("reads, filters, degrades and scopes memory rows", async () => {
    const saved = await repo.addMemory({
      workspaceId: 1,
      profileId,
      kind: "goal",
      key: "emergency_fund",
      value: { months: 6 },
      source: "user",
      confidence: 1,
      expiresAt: null,
    });
    expect((await repo.readMemory(1, profileId, "goal")).some((row) => row.id === saved.id)).toBe(
      true,
    );
    expect((await repo.readMemory(1, profileId)).length).toBeGreaterThan(0);

    const expired = await repo.addMemory({
      workspaceId: 1,
      profileId,
      kind: "preference",
      key: "expired",
      value: true,
      source: "pip",
      confidence: 0.5,
      expiresAt: "2000-01-01 00:00:00",
    });
    expect(
      (await repo.readMemory(1, profileId, "preference")).some((row) => row.id === expired.id),
    ).toBe(false);

    await pg.owner.query("UPDATE pip_memory SET value_json = $1::jsonb WHERE id = $2", [
      JSON.stringify("not-json"),
      saved.id,
    ]);
    expect(
      (await repo.readMemory(1, profileId, "goal")).find((row) => row.id === saved.id)?.value,
    ).toBeNull();

    const updated = await repo.updateMemory({
      workspaceId: 1,
      profileId,
      id: saved.id,
      kind: "goal",
      key: "emergency_fund",
      value: { target: 50_000, by: "2027-06" },
      expiresAt: null,
    });
    expect(updated?.value).toEqual({ target: 50_000, by: "2027-06" });
    expect(
      await repo.updateMemory({
        workspaceId: 1,
        profileId,
        id: 999_999,
        kind: "goal",
        key: "missing",
        value: null,
        expiresAt: null,
      }),
    ).toBeNull();

    expect(await repo.deleteMemory(1, null, saved.id)).toBe(false);
    expect(await repo.deleteMemory(1, profileId, saved.id)).toBe(true);
  });
});

describe("Pip repository briefings, runs and export branches", () => {
  const briefing = {
    asOf: "2026-12-01",
    generatedAt: "2026-12-01T06:00:00.000Z",
    items: [{ key: "k", tone: "good" as const, title: "t", body: "b", evidence: [] }],
  };

  it("saves, delivers and reads briefings, skipping corrupt payloads", async () => {
    expect(await repo.hasBriefingDelivery(1, "2026-12-01", "in_app")).toBe(false);
    await repo.saveBriefing({ workspaceId: 1, asOf: "2026-12-01", locale: "en", briefing });
    expect(await repo.hasBriefingDelivery(1, "2026-12-01", "in_app")).toBe(true);
    expect(await repo.latestBriefing(1, "en")).toMatchObject({ asOf: "2026-12-01" });
    expect(await repo.latestBriefing(1, "he")).toBeNull();
    expect(await repo.latestBriefing(999, "en")).toBeNull();

    await repo.saveBriefing({
      workspaceId: 1,
      asOf: "2026-12-01",
      locale: "en",
      briefing,
      channel: "telegram",
    });

    await pg.owner.query(
      `INSERT INTO pip_briefings (workspace_id, as_of, locale, payload_json, channel)
       VALUES (1, '2026-12-02', 'en', $1::jsonb, 'in_app')`,
      [JSON.stringify("not-json")],
    );
    expect(await repo.latestBriefing(1, "en")).toBeNull();

    await repo.setBriefingFeedback({
      workspaceId: 1,
      asOf: "2026-12-01",
      locale: "en",
      feedback: "acted",
    });
    const row = await pg.owner.get<{ feedback: string }>(
      `SELECT feedback FROM pip_briefings
       WHERE workspace_id = 1 AND as_of = '2026-12-01' AND channel = 'in_app' AND locale = 'en'`,
    );
    expect(row?.feedback).toBe("acted");
  });

  it("stores agent runs and evaluations and prunes on request", async () => {
    const t = await thread();
    await repo.addAgentRun({
      workspaceId: 1,
      threadId: t.id,
      requestId: "req",
      provider: "ollama",
      model: "llama",
      status: "fallback",
      steps: 1,
      toolCallCount: 2,
      promptTokens: 3,
      completionTokens: 4,
      costMicros: 5,
      latencyMs: 6,
    });
    await repo.saveEvalRun({
      workspaceId: null,
      suite: "pip-planner-v1",
      total: 2,
      passed: 1,
      failed: 1,
      payload: { cases: [] },
    });
    expect(await repo.prunePipRetention(0, 0)).toMatchObject({
      messages: expect.any(Number),
      memory: expect.any(Number),
      runs: expect.any(Number),
      briefings: expect.any(Number),
      evaluations: expect.any(Number),
    });
  });

  it("exports readable data and wipes only one workspace", async () => {
    const exported = await repo.exportPipData(1);
    expect(exported.threads.length).toBeGreaterThan(0);
    expect(exported.messages.length).toBeGreaterThan(0);
    expect(exported.consents.some((row) => row.provider === "openai")).toBe(true);
    expect(exported.briefings.length).toBeGreaterThan(0);

    await repo.wipePipData(1);
    expect((await repo.exportPipData(1)).threads).toEqual([]);
    expect((await repo.exportPipData(1)).briefings).toEqual([]);
  });
});
