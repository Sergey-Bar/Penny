import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let db: typeof import("@/server/db");
let repo: typeof import("@/server/pip/repository");
let profiles: typeof import("@/server/db/queries/profiles");
let profileId: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-pip-repo-"));
  db = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db.getDb());
  repo = await import("@/server/pip/repository");
  profiles = await import("@/server/db/queries/profiles");
  profileId = profiles.createProfile("Repo Tester").id;
});

const thread = (locale: "he" | "en" = "en", title?: string) =>
  repo.createThread({ workspaceId: 1, profileId: null, locale, title });

const rawMessage = (threadId: number, evidenceJson: string) =>
  Number(
    db
      .getDb()
      .prepare(
        "INSERT INTO pip_messages (thread_id, workspace_id, role, content, evidence_json) VALUES (?, 1, 'assistant', 'x', ?)",
      )
      .run(threadId, evidenceJson).lastInsertRowid,
  );

const rawTool = (
  threadId: number,
  messageId: number | null,
  argumentsJson: string,
  tool = "cash.toPayday",
) =>
  Number(
    db
      .getDb()
      .prepare(
        "INSERT INTO pip_tool_calls (thread_id, message_id, workspace_id, tool_name, risk_tier, arguments_json, status) VALUES (?, ?, 1, ?, 'read', ?, 'ok')",
      )
      .run(threadId, messageId, tool, argumentsJson).lastInsertRowid,
  );

describe("Pip repository parsing and thread branches", () => {
  it("degrades corrupt evidence and tool arguments to empty values", () => {
    const t = thread();
    const corruptEvidence = rawMessage(t.id, "not-json");
    const objectEvidence = rawMessage(t.id, "{}");
    const plain = rawMessage(t.id, "[]");
    rawTool(t.id, corruptEvidence, "not-json");
    rawTool(t.id, objectEvidence, "null");
    rawTool(t.id, null, "{}", "unattached");

    const messages = repo.listMessages(1, t.id);
    expect(messages.find((m) => m.id === corruptEvidence)?.evidence).toEqual([]);
    expect(messages.find((m) => m.id === objectEvidence)?.evidence).toEqual([]);
    expect(messages.find((m) => m.id === plain)?.toolCalls).toEqual([]);
    expect(messages.find((m) => m.id === corruptEvidence)?.toolCalls[0]?.arguments).toEqual({});
    expect(messages.find((m) => m.id === objectEvidence)?.toolCalls[0]?.arguments).toEqual({});
  });

  it("uses locale titles, hides deleted threads and reports missing deletes", () => {
    expect(thread("en").title).toBe("New conversation");
    expect(thread("he").title).toBe("שיחה חדשה");
    expect(thread("en", "Explicit").title).toBe("Explicit");

    expect(repo.getThread(1, 999999)).toBeNull();
    const removed = thread();
    db.getDb().prepare("UPDATE pip_threads SET status = 'deleted' WHERE id = ?").run(removed.id);
    expect(repo.getThread(1, removed.id)).toBeNull();

    expect(repo.deleteThread(1, 999999)).toBe(false);
    expect(repo.deleteThread(1, removed.id)).toBe(true);
  });

  it("stores message status, unattached tool calls and empty attachment lists", () => {
    const t = thread();
    const message = repo.addMessage({
      workspaceId: 1,
      threadId: t.id,
      role: "assistant",
      content: "answer",
      status: "failed",
    });
    expect(message.id).toBeGreaterThan(0);

    const toolId = repo.addToolCall({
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
    repo.attachToolCalls(message.id, []);
    expect(repo.listMessages(1, t.id).find((row) => row.id === message.id)?.toolCalls).toEqual([]);

    repo.attachToolCalls(message.id, [toolId]);
    const call = repo.listMessages(1, t.id).find((row) => row.id === message.id)?.toolCalls[0];
    expect(call).toMatchObject({
      tool: "cash.toPayday",
      evidenceId: null,
      durationMs: 0,
      arguments: {},
    });
  });
});

describe("Pip repository feedback and consent branches", () => {
  it("records helpful and unhelpful feedback with missing lookups", () => {
    const t = thread();
    const message = repo.addMessage({
      workspaceId: 1,
      threadId: t.id,
      role: "assistant",
      content: "answer",
    });
    repo.addFeedback({
      workspaceId: 1,
      threadId: t.id,
      messageId: message.id,
      helpful: false,
    });
    expect(repo.latestFeedback(1, message.id)).toBe(false);
    expect(repo.latestFeedback(1, 999999)).toBeNull();
  });

  it("handles malformed consent scopes and every required-scope shape", () => {
    repo.setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["minimized_facts", "tool_results"],
      granted: false,
    });
    expect(repo.hasConsent(1, "openai", "minimized_facts"), "a denied consent grants nothing").toBe(
      false,
    );

    repo.setConsent({
      workspaceId: 1,
      provider: "openai",
      scopes: ["minimized_facts", "tool_results"],
      granted: true,
    });
    expect(repo.hasConsent(1, "openai")).toBe(true);
    expect(repo.hasConsent(1, "openai", "minimized_facts")).toBe(true);
    expect(repo.hasConsent(1, "openai", ["minimized_facts", "tool_results"])).toBe(true);
    expect(repo.hasConsent(1, "openai", ["minimized_facts", "missing"])).toBe(false);
    expect(repo.hasConsent(1, "missing")).toBe(false);

    db.getDb()
      .prepare(
        "UPDATE pip_consents SET scopes_json = ? WHERE workspace_id = 1 AND provider = 'openai'",
      )
      .run("not-json");
    expect(repo.listConsent(1).find((row) => row.provider === "openai")?.scopes).toEqual([]);

    db.getDb()
      .prepare(
        "UPDATE pip_consents SET scopes_json = ? WHERE workspace_id = 1 AND provider = 'openai'",
      )
      .run(JSON.stringify({ a: 1 }));
    expect(repo.listConsent(1).find((row) => row.provider === "openai")?.scopes).toEqual([]);

    db.getDb()
      .prepare(
        "UPDATE pip_consents SET scopes_json = ? WHERE workspace_id = 1 AND provider = 'openai'",
      )
      .run(JSON.stringify([1, "kept", null]));
    expect(repo.listConsent(1).find((row) => row.provider === "openai")?.scopes).toEqual(["kept"]);
  });
});

describe("Pip repository memory branches", () => {
  it("reads, filters, degrades and scopes memory rows", () => {
    const saved = repo.addMemory({
      workspaceId: 1,
      profileId,
      kind: "goal",
      key: "emergency_fund",
      value: { months: 6 },
      source: "user",
      confidence: 1,
      expiresAt: null,
    });
    expect(repo.readMemory(1, profileId, "goal").some((row) => row.id === saved.id)).toBe(true);
    expect(repo.readMemory(1, profileId).length).toBeGreaterThan(0);

    const expired = repo.addMemory({
      workspaceId: 1,
      profileId,
      kind: "preference",
      key: "expired",
      value: true,
      source: "pip",
      confidence: 0.5,
      expiresAt: "2000-01-01 00:00:00",
    });
    expect(repo.readMemory(1, profileId, "preference").some((row) => row.id === expired.id)).toBe(
      false,
    );

    db.getDb().prepare("UPDATE pip_memory SET value_json = 'not-json' WHERE id = ?").run(saved.id);
    expect(repo.readMemory(1, profileId, "goal").find((row) => row.id === saved.id)?.value).toBe(
      null,
    );

    const updated = repo.updateMemory({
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
      repo.updateMemory({
        workspaceId: 1,
        profileId,
        id: 999_999,
        kind: "goal",
        key: "missing",
        value: null,
        expiresAt: null,
      }),
    ).toBeNull();

    expect(repo.deleteMemory(1, null, saved.id)).toBe(false);
    expect(repo.deleteMemory(1, profileId, saved.id)).toBe(true);
  });
});

describe("Pip repository briefings, runs and export branches", () => {
  const briefing = {
    asOf: "2026-12-01",
    generatedAt: "2026-12-01T06:00:00.000Z",
    items: [{ key: "k", tone: "good" as const, title: "t", body: "b", evidence: [] }],
  };

  it("saves, delivers and reads briefings, skipping corrupt payloads", () => {
    expect(repo.hasBriefingDelivery(1, "2026-12-01", "in_app")).toBe(false);
    repo.saveBriefing({ workspaceId: 1, asOf: "2026-12-01", locale: "en", briefing });
    expect(repo.hasBriefingDelivery(1, "2026-12-01", "in_app")).toBe(true);
    expect(repo.latestBriefing(1, "en")).toMatchObject({ asOf: "2026-12-01" });
    expect(repo.latestBriefing(1, "he")).toBeNull();
    expect(repo.latestBriefing(999, "en")).toBeNull();

    repo.saveBriefing({
      workspaceId: 1,
      asOf: "2026-12-01",
      locale: "en",
      briefing,
      channel: "telegram",
    });

    db.getDb()
      .prepare(
        "INSERT INTO pip_briefings (workspace_id, as_of, locale, payload_json, channel) VALUES (1, '2026-12-02', 'en', 'not-json', 'in_app')",
      )
      .run();
    expect(repo.latestBriefing(1, "en")).toBeNull();

    repo.setBriefingFeedback({
      workspaceId: 1,
      asOf: "2026-12-01",
      locale: "en",
      feedback: "acted",
    });
    expect(
      (
        db
          .getDb()
          .prepare(
            "SELECT feedback FROM pip_briefings WHERE workspace_id = 1 AND as_of = '2026-12-01' AND channel = 'in_app' AND locale = 'en'",
          )
          .get() as { feedback: string }
      ).feedback,
    ).toBe("acted");
  });

  it("stores agent runs and evaluations and prunes on request", () => {
    const t = thread();
    repo.addAgentRun({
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
    repo.saveEvalRun({
      workspaceId: null,
      suite: "pip-planner-v1",
      total: 2,
      passed: 1,
      failed: 1,
      payload: { cases: [] },
    });
    expect(repo.prunePipRetention(0, 0)).toMatchObject({
      messages: expect.any(Number),
      memory: expect.any(Number),
      runs: expect.any(Number),
      briefings: expect.any(Number),
      evaluations: expect.any(Number),
    });
  });

  it("exports readable data and wipes only one workspace", () => {
    const exported = repo.exportPipData(1);
    expect(exported.threads.length).toBeGreaterThan(0);
    expect(exported.messages.length).toBeGreaterThan(0);
    expect(exported.consents.some((row) => row.provider === "openai")).toBe(true);
    expect(exported.briefings.length).toBeGreaterThan(0);

    repo.wipePipData(1);
    expect(repo.exportPipData(1).threads).toEqual([]);
    expect(repo.exportPipData(1).briefings).toEqual([]);
  });
});
