import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";

let proxy: typeof import("@/proxy").proxy;
let lock: typeof import("@/server/lib/app-lock");
let token = "";

const viaProxy = (route: string) =>
  proxy(
    new NextRequest(`http://127.0.0.1:3000/api/v1/${route}`, {
      headers: { host: "127.0.0.1:3000", authorization: `Bearer ${token}` },
    }),
  );

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-token-lock-"));
  const db = (await import("@/server/db")).getDb();
  ({ proxy } = await import("@/proxy"));
  lock = await import("@/server/lib/app-lock");
  const { createApiToken } = await import("@/server/auth/api-tokens");
  const ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
  db.prepare(
    "INSERT INTO assets (workspace_id, name, type, currency, manual_value) VALUES (?, 'Fund', 'pension', 'ILS', 5000)",
  ).run(ws);
  token = createApiToken(ws, {
    name: "all",
    scopes: ["read:transactions", "read:reports", "read:networth", "read:pension"],
  }).token;
});

describe("read-only API", () => {
  it("answers every route with a valid token, and none without one", async () => {
    const routes = {
      networth: await import("@/app/api/v1/networth/route"),
      pension: await import("@/app/api/v1/pension/route"),
      "reports/pack": await import("@/app/api/v1/reports/pack/route"),
      transactions: await import("@/app/api/v1/transactions/route"),
    };
    for (const [name, route] of Object.entries(routes)) {
      const call = (headers: Record<string, string>) =>
        (route.GET as (request: Request) => Promise<Response>)(
          new Request(`http://127.0.0.1:3000/api/v1/${name}`, { headers }),
        );
      const response = await call({ authorization: `Bearer ${token}` });
      expect(response.status, name).toBe(200);
      if (name === "pension")
        expect((await response.json()).accounts).toMatchObject([{ label: "Fund", value: 5000 }]);
      expect((await call({})).status, name).toBe(401);
    }
  });

  it("reads nothing while the app is locked, even though the data key is still in memory", async () => {
    expect(viaProxy("transactions").status).toBe(200);
    await lock.enableLock("correct horse", 15);
    expect(viaProxy("transactions").status).toBe(423);

    const session = lock.createSession();
    expect(viaProxy("transactions").status).toBe(200);
    lock.endSession(session);
    expect(viaProxy("transactions").status).toBe(423);

    // Idle timeout: token calls must not have kept the expired session alive.
    lock.createSession(Date.now() - 16 * 60_000);
    expect(viaProxy("transactions").status).toBe(423);
    expect(await viaProxy("transactions").json()).toMatchObject({ code: "core_locked" });
  });
});
