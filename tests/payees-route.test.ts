import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-payees-route-"));

let GET: typeof import("@/app/api/payees/route").GET;
let POST: typeof import("@/app/api/payees/route").POST;
let adminCookie: string;
let foreignCookie: string;

beforeAll(async () => {
  const { getDb } = await import("@/server/db");
  getDb();
  const { createUser, newSession, USER_COOKIE } = await import("@/server/lib/user-access");
  const admin = createUser("Owner", "payees-owner", "a-long-owner-password", true);
  const foreign = createUser("Foreign", "payees-foreign", "a-long-foreign-password");
  adminCookie = `${USER_COOKIE}=${newSession(admin)}`;
  foreignCookie = `${USER_COOKIE}=${newSession(foreign)}`;
  const route = await import("@/app/api/payees/route");
  GET = route.GET;
  POST = route.POST;
});

const get = (cookie?: string, workspace = "1") =>
  new Request("http://127.0.0.1/api/payees", {
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(workspace ? { "x-workspace-id": workspace } : {}),
    },
  });
const post = (body?: string) =>
  new Request("http://127.0.0.1/api/payees", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: adminCookie },
    body,
  });

describe("payees route boundary and workspace policy", () => {
  it("returns the payees envelope for a member", async () => {
    const res = await GET(get(adminCookie));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { payees?: unknown };
    expect(Array.isArray(body.payees)).toBe(true);
  });

  it("401s without a session and 403s for a foreign workspace", async () => {
    expect((await GET(get())).status).toBe(401);
    const foreign = await GET(get(foreignCookie));
    expect(foreign.status).toBe(403);
    expect(await foreign.json()).toMatchObject({ code: "forbidden" });
  });

  it("creates a payee with the documented envelope", async () => {
    const res = await POST(post(JSON.stringify({ action: "create", name: "Synthetic Payee" })));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { payee?: { id?: number; name?: string } };
    expect(body.payee).toMatchObject({ name: "Synthetic Payee" });
    expect(Number.isSafeInteger(body.payee?.id)).toBe(true);
  });

  it("answers malformed bodies with 4xx, never 5xx", async () => {
    for (const body of [undefined, "not json", "null", "[]", "{}", '"x"']) {
      const res = await POST(post(body));
      expect(res.status, String(body)).toBeGreaterThanOrEqual(400);
      expect(res.status, String(body)).toBeLessThan(500);
    }
  });

  it("rejects an unknown action and invalid ids with 4xx", async () => {
    for (const body of [
      { action: "alias", id: "abc", pattern: "x" },
      { action: "alias", id: true, pattern: "x" },
      { action: "merge", id: 0 },
      { action: "merge", id: 1, targetId: true },
      { action: "nope" },
    ]) {
      const res = await POST(post(JSON.stringify(body)));
      expect(res.status, JSON.stringify(body)).toBeGreaterThanOrEqual(400);
      expect(res.status, JSON.stringify(body)).toBeLessThan(500);
    }
  });
});
