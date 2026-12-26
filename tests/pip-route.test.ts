import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: () => 1,
}));

vi.mock("@/server/lib/pip-mode", () => ({
  isPipEnabled: () => process.env.PENNY_PIP_KILL !== "1",
  pipProviderName: () => null,
  isPipKillSwitch: () => process.env.PENNY_PIP_KILL === "1",
}));

let pg: TestDatabase;
const { POST } = await import("@/app/api/pip/chat/route");
const threadsRoute = await import("@/app/api/pip/threads/route");
const threadRoute = await import("@/app/api/pip/threads/[id]/route");
const feedbackRoute = await import("@/app/api/pip/threads/[id]/feedback/route");

beforeAll(async () => {
  pg = await createTestDatabase("penny_pip_route");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Route', 'route') ON CONFLICT DO NOTHING",
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("Pip chat route", () => {
  it("streams meta, tool, evidence and done events", async () => {
    const response = await POST(
      new Request("http://localhost/api/pip/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": "1" },
        body: JSON.stringify({ message: "Can I afford 4000 now?", locale: "en" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const body = await response.text();
    expect(body).toContain('"type":"meta"');
    expect(body).toContain('"type":"tool"');
    expect(body).toContain('"type":"done"');
    expect(body).toContain("cash.toPayday");
  });

  it("lists the stored thread", async () => {
    const response = await threadsRoute.GET(
      new Request("http://localhost/api/pip/threads", {
        headers: { "x-workspace-id": "1" },
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { threads: { id: number }[] };
    expect(body.threads.length).toBeGreaterThan(0);
  });

  it("refuses chat when the kill switch is on", async () => {
    process.env.PENNY_PIP_KILL = "1";
    try {
      const response = await POST(
        new Request("http://localhost/api/pip/chat", {
          method: "POST",
          headers: { "content-type": "application/json", "x-workspace-id": "1" },
          body: JSON.stringify({ message: "Hello" }),
        }),
      );
      expect(response.status).toBe(409);
    } finally {
      delete process.env.PENNY_PIP_KILL;
    }
  });

  it("rejects non-decimal thread and feedback message ids", async () => {
    const headers = { "x-workspace-id": "1" };
    for (const id of ["0x1", "1e1", "01", "0", "-1", "1.5", " 1"]) {
      const params = { params: Promise.resolve({ id }) };
      expect(
        (
          await threadRoute.GET(
            new Request("http://localhost/api/pip/threads/1", { headers }),
            params,
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await feedbackRoute.GET(
            new Request("http://localhost/api/pip/threads/1/feedback?messageId=1", { headers }),
            params,
          )
        ).status,
      ).toBe(404);
    }
    for (const messageId of ["0x1", "1e1", "01", "0", "-1", "1.5", " 1"]) {
      const response = await feedbackRoute.GET(
        new Request(
          `http://localhost/api/pip/threads/1/feedback?messageId=${encodeURIComponent(messageId)}`,
          { headers },
        ),
        { params: Promise.resolve({ id: "1" }) },
      );
      expect(response.status).toBe(400);
    }
  });
});
