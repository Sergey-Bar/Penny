import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import type { TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-quick-add-"));
  vi.resetModules();
  globalThis.__pennyDataKey = undefined;
  const { createTestDatabase } = await import("./v3/helpers/postgres");
  testDb = await createTestDatabase("penny_quick_add");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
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

const quickAdd = (body: unknown, auth?: string) =>
  new Request("http://127.0.0.1/api/quick-add", {
    method: "POST",
    headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
    body: JSON.stringify(body),
  });
const tokens = (method: string, body?: unknown, query = "") =>
  new Request(`http://127.0.0.1/api/device-tokens${query}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("phone quick-add", () => {
  it("needs a live device token, stores only its hash, and stops working once revoked", async () => {
    const route = await import("@/app/api/quick-add/route");
    const tokenRoute = await import("@/app/api/device-tokens/route");

    expect((await route.POST(quickAdd({ amount: 10, description: "קפה" }))).status).toBe(401);
    expect(
      (await route.POST(quickAdd({ amount: 10, description: "קפה" }, "Bearer pdt_guess"))).status,
    ).toBe(401);

    const { id, token } = (await (
      await tokenRoute.POST(tokens("POST", { name: "iPhone" }))
    ).json()) as {
      id: number;
      token: string;
    };
    expect(token).toMatch(/^pdt_[\w-]{43}$/);
    const stored = await testDb.owner.get<{ token_hash: string }>(
      "SELECT token_hash FROM device_tokens WHERE id = $1",
      [id],
    );
    expect(stored?.token_hash).not.toContain(token);
    const listed = await (await tokenRoute.GET(tokens("GET"))).text();
    expect(listed).not.toContain(token);

    const ok = await route.POST(
      quickAdd({ amount: "42,5", description: "קפה" }, `Bearer ${token}`),
    );
    expect(ok.status).toBe(200);
    const txId = ((await ok.json()) as { id: number }).id;
    expect(
      await testDb.owner.get(
        "SELECT charged_amount::float8 AS charged_amount, provider FROM transactions WHERE id = $1",
        [txId],
      ),
    ).toEqual({
      charged_amount: -42.5,
      provider: "cash",
    });
    expect((await route.POST(quickAdd({ amount: -1 }, `Bearer ${token}`))).status).toBe(400);

    await tokenRoute.DELETE(tokens("DELETE", undefined, `?id=${id}`));
    expect(
      (await route.POST(quickAdd({ amount: 10, description: "קפה" }, `Bearer ${token}`))).status,
    ).toBe(401);
  });

  it("lets the proxy pass only token-bearing POSTs, without browser credentials", async () => {
    const { proxy } = await import("@/proxy");
    const req = (method: string, headers: Record<string, string>) =>
      new NextRequest("http://127.0.0.1:3000/api/quick-add", {
        method,
        headers: { host: "127.0.0.1:3000", ...headers },
      });
    expect((await proxy(req("POST", {}))).status).toBe(401);
    expect((await proxy(req("GET", { authorization: "Bearer x" }))).status).toBe(401);
    expect(
      (await proxy(req("POST", { authorization: "Bearer x", "sec-fetch-site": "cross-site" })))
        .status,
    ).toBe(401);
    expect(
      (await proxy(req("POST", { authorization: "Bearer x", host: "evil.example" }))).status,
    ).toBe(403);
    const passed = await proxy(
      req("POST", { authorization: "Bearer x", "x-workspace-id": "2", cookie: "a=b" }),
    );
    expect(passed.status).toBe(200);
    expect(passed.headers.get("x-middleware-request-authorization")).toBe("Bearer x");
    expect(passed.headers.get("x-middleware-request-x-workspace-id")).toBeNull();
    expect(passed.headers.get("x-middleware-request-cookie")).toBeNull();
    // Other writes keep the same-origin rule.
    expect(
      (
        await proxy(
          new NextRequest("http://127.0.0.1:3000/api/transactions/manual", {
            method: "POST",
            headers: { host: "127.0.0.1:3000", authorization: "Bearer x" },
          }),
        )
      ).status,
    ).toBe(403);
  });
});
