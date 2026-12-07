import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let first: number;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-ws-context-"));
  const db = (await import("@/server/db")).getDb();
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(db);
  first = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
});

const request = (workspaceId?: string) =>
  new Request("http://127.0.0.1/api/test", {
    headers: workspaceId == null ? {} : { "x-workspace-id": workspaceId },
  });

describe("getWorkspaceIdFromRequest", () => {
  it("uses the explicit workspace when it exists, and falls back only when absent", async () => {
    const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
    expect(getWorkspaceIdFromRequest(request(String(first)))).toBe(first);
    expect(getWorkspaceIdFromRequest(request())).toBe(first);
  });

  it("rejects an unknown or invalid explicit workspace instead of falling back to real data", async () => {
    const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
    expect(() => getWorkspaceIdFromRequest(request("999999"))).toThrow(/Workspace access denied/);
    expect(() => getWorkspaceIdFromRequest(request("nope"))).toThrow(/Workspace access denied/);
    expect(() => getWorkspaceIdFromRequest(request("0"))).toThrow(/Workspace access denied/);
  });
});
