import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  nextWebhookAttempt,
  normalizeWebhookEvents,
  validateWebhookUrl,
  verifyWebhookSignature,
} from "@/lib/webhooks";
import { normalizeTokenScopes } from "@/lib/api-tokens";

let db: ReturnType<typeof import("@/server/db").getDb>;
let tokens: typeof import("@/server/auth/api-tokens");
let webhooks: typeof import("@/server/webhooks/service");
let ws = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-tokens-"));
  db = (await import("@/server/db")).getDb();
  tokens = await import("@/server/auth/api-tokens");
  webhooks = await import("@/server/webhooks/service");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

describe("webhook addresses", () => {
  it.each([
    "nonsense",
    "https://localhost./x",
    "https://app.localhost/x",
    "https://printer.local/x",
    "https://metadata.google.internal/x",
    "https://0x7f000001/x",
    "https://0.0.0.0/x",
    "https://100.64.0.1/x",
    "https://172.16.0.1/x",
    "https://192.168.1.1/x",
    "https://224.0.0.1/x",
    "https://[::1]/x",
    "https://[::ffff:127.0.0.1]/x",
    "https://[fd00::1]/x",
    "https://[fe80::1]/x",
  ])("blocks %s", (url) => {
    expect(validateWebhookUrl(url).ok).toBe(false);
  });

  it.each([
    "https://fcbank.example.com/x",
    "https://10.example.com/x",
    "https://8.8.8.8/x",
    "https://172.32.0.1/x",
    "https://[2606:4700::1111]/x",
  ])("allows %s", (url) => {
    expect(validateWebhookUrl(url).ok).toBe(true);
  });

  it("rejects malformed signatures and event lists", () => {
    expect(verifyWebhookSignature("s", "{}", "t=x,v1=1")).toBe(false);
    expect(verifyWebhookSignature("s", "{}", "t=1000", 1000)).toBe(false);
    expect(verifyWebhookSignature("s", "{}", `t=1000,v1=${"é".repeat(64)}`, 1000)).toBe(false);
    expect(normalizeWebhookEvents([])).toBeNull();
    expect(nextWebhookAttempt(0, 0).delaySeconds).toBe(60);
  });
});

describe("webhook delivery", () => {
  it("stores the signing secret encrypted and signs with the original", async () => {
    const { id, secret } = webhooks.registerWebhookEndpoint(ws, {
      url: "https://example.com/x",
      events: ["sync.failed"],
    });
    const row = db.prepare("SELECT secret FROM webhook_endpoints WHERE id = ?").get(id);
    expect(JSON.stringify(row)).not.toContain(secret);
    expect(webhooks.listWebhookEndpoints(ws)[0]).not.toHaveProperty("secret");
    webhooks.enqueueWebhookEvent(ws, "sync.failed", { run: 1 });
    let signed = false;
    const receive: typeof fetch = async (_url, init) => {
      const signature = new Headers(init?.headers).get("X-Penny-Signature")!;
      signed = verifyWebhookSignature(secret, String(init?.body), signature);
      return new Response(null, { status: 204 });
    };
    await webhooks.deliverDueWebhooks(ws, receive, new Date(Date.now() + 1000));
    expect(signed).toBe(true);
    webhooks.deleteWebhookEndpoint(ws, id);
  });

  it("gives up after the last retry and records why", async () => {
    expect(() =>
      webhooks.registerWebhookEndpoint(ws, { url: "https://example.com/x", events: [] }),
    ).toThrow("event");
    const { id } = webhooks.registerWebhookEndpoint(ws, {
      url: "https://example.com/x",
      events: ["sync.failed"],
    });
    expect(webhooks.enqueueWebhookEvent(ws, "sync.completed", {})).toEqual([]);
    const [delivery] = webhooks.enqueueWebhookEvent(ws, "sync.failed", {});
    const offline: typeof fetch = async () => {
      throw new Error("offline");
    };
    await webhooks.deliverDueWebhooks(ws, offline, new Date(Date.now() + 1000));
    expect(webhooks.listWebhookDeliveries(ws)[0]).toMatchObject({
      status: "pending",
      lastError: "offline",
    });
    // An address that became private after it was registered is refused at send time.
    db.prepare("UPDATE webhook_endpoints SET url = 'https://127.0.0.1/x' WHERE id = ?").run(id);
    await webhooks.deliverDueWebhooks(ws, offline, new Date(Date.now() + 86_400_000));
    expect(webhooks.listWebhookDeliveries(ws)[0].lastError).toContain("public");
    for (let i = 0; i < 3; i++) webhooks.recordDeliveryAttempt(ws, delivery, { ok: false });
    expect(webhooks.listWebhookDeliveries(ws)[0]).toMatchObject({ status: "dead", attempts: 5 });
    webhooks.recordDeliveryAttempt(ws, delivery, { ok: true });
    expect(webhooks.listWebhookDeliveries(ws)[0].status).toBe("dead");
    db.prepare("UPDATE webhook_endpoints SET events_json = '{' WHERE id = ?").run(id);
    expect(webhooks.listWebhookEndpoints(ws)[0].events).toEqual([]);
    expect(webhooks.deleteWebhookEndpoint(ws, id)).toBe(true);
    expect(webhooks.deleteWebhookEndpoint(ws, id)).toBe(false);
  });
});

describe("API tokens", () => {
  it("defaults to two read scopes and refuses bad input", () => {
    expect(normalizeTokenScopes(undefined)).toEqual(["read:transactions", "read:networth"]);
    expect(normalizeTokenScopes([])).toBeNull();
    expect(() => tokens.createApiToken(ws, { name: " " })).toThrow("name");
    expect(() => tokens.createApiToken(ws, { name: "x", scopes: ["write"] })).toThrow("scopes");
  });

  it("limits the rate and refuses unknown, damaged and revoked tokens", () => {
    const { id, token } = tokens.createApiToken(ws, { name: "x" });
    const read = (value: string, limit = 60) =>
      tokens.verifyApiToken(value, "read:transactions", { now: 1000, limit });
    expect(read(token, 1)).not.toBeNull();
    expect(read(token, 1)).toBeNull();
    expect(read("short")).toBeNull();
    expect(read(`pny_${"a".repeat(43)}`)).toBeNull();
    db.prepare("UPDATE api_tokens SET scopes_json = '{' WHERE id = ?").run(id);
    expect(read(token)).toBeNull();
    expect(tokens.listApiTokens(ws)[0].scopes).toEqual([]);
    expect(tokens.revokeApiToken(ws, id)).toBe(true);
    expect(tokens.revokeApiToken(ws, id)).toBe(false);
  });

  it.each(["lan", "remote"])("refuses a forged loopback address while %s access is on", (mode) => {
    const { token } = tokens.createApiToken(ws, { name: "x" });
    const read = () =>
      tokens.verifyApiToken(token, "read:transactions", { remoteAddress: "127.0.0.1" });
    expect(read()).not.toBeNull();
    const flag = path.join(process.env.PENNY_DATA_DIR!, "lan-access.json");
    if (mode === "lan") fs.writeFileSync(flag, "{}");
    else process.env.PENNY_REMOTE_ACCESS = "proxy";
    try {
      expect(read()).toBeNull();
    } finally {
      fs.rmSync(flag, { force: true });
      delete process.env.PENNY_REMOTE_ACCESS;
    }
    expect(read()).not.toBeNull();
  });

  it("reads the bearer header", () => {
    const from = (headers: Record<string, string>) =>
      tokens.bearerToken(new Request("http://127.0.0.1/", { headers }));
    expect(from({ authorization: "Bearer abc" })).toBe("abc");
    expect(from({ authorization: "Basic abc" })).toBeNull();
    expect(from({})).toBeNull();
  });
});
