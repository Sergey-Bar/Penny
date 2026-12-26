import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import type { TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-device-scope-"));
  vi.resetModules();
  globalThis.__pennyDataKey = undefined;
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_device_scope");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  await testDb.owner.query(
    "SELECT setval(pg_get_serial_sequence('workspaces', 'id'), (SELECT MAX(id) FROM workspaces))",
  );
  (await import("@/server/db")).getDb();
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("./v3/helpers/postgres");
  await stopSharedPostgres();
});

const quickAdd = (auth: string, headers: Record<string, string> = {}) =>
  new Request("http://127.0.0.1/api/quick-add", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: auth, ...headers },
    body: JSON.stringify({ amount: 25, description: "מאפייה" }),
  });

describe("device tokens across workspaces", () => {
  it("writes only into the token's own workspace, whatever header is sent", async () => {
    const tokens = await import("@/server/lib/device-tokens");
    const route = await import("@/app/api/quick-add/route");
    const row = await testDb.owner.get<{ id: string }>(
      `INSERT INTO workspaces (name, slug) VALUES ('Other', 'other') RETURNING id::text AS id`,
    );
    const main = 1;
    const other = Number(row!.id);
    const { id, token } = await tokens.createDeviceToken(testDb.owner, other, "Phone");

    // The route never reads x-workspace-id: the token alone picks the workspace.
    const res = await route.POST(quickAdd(`Bearer ${token}`, { "x-workspace-id": String(main) }));
    expect(res.status).toBe(200);
    const txId = ((await res.json()) as { id: number }).id;
    expect(
      (
        await testDb.owner.get<{ workspace_id: string }>(
          "SELECT workspace_id::text AS workspace_id FROM transactions WHERE id = $1",
          [txId],
        )
      )?.workspace_id,
    ).toBe(String(other));

    // The main workspace can neither see nor revoke it.
    expect(await tokens.listDeviceTokens(testDb.owner, main)).toEqual([]);
    expect(await tokens.revokeDeviceToken(testDb.owner, main, id)).toBe(false);
    expect((await tokens.listDeviceTokens(testDb.owner, other))[0].lastUsedAt).not.toBeNull();

    expect(await tokens.revokeDeviceToken(testDb.owner, other, id)).toBe(true);
    expect((await route.POST(quickAdd(`Bearer ${token}`))).status).toBe(401);
  });

  it("refuses malformed headers and an oversized token", async () => {
    const tokens = await import("@/server/lib/device-tokens");
    const ws = 1;
    await expect(tokens.createDeviceToken(testDb.owner, ws, "  ")).rejects.toThrow();
    const { token } = await tokens.createDeviceToken(testDb.owner, ws, "Tablet");
    expect(await tokens.verifyDeviceToken(testDb.owner, `bearer ${token}`)).toMatchObject({
      workspaceId: ws,
    });
    for (const bad of [
      null,
      token,
      `Bearer ${token} extra`,
      `Basic ${token}`,
      `Bearer ${token.slice(4)}`,
      `Bearer ${token}${"a".repeat(100)}`,
    ])
      expect(await tokens.verifyDeviceToken(testDb.owner, bad)).toBeNull();
  });

  it("blocks a same-site page from posting with a token", async () => {
    const { proxy } = await import("@/proxy");
    const res = await proxy(
      new NextRequest("http://127.0.0.1:3000/api/quick-add", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3000",
          authorization: "Bearer x",
          "sec-fetch-site": "same-site",
        },
      }),
    );
    expect(res.status).toBe(401);
  });
});
