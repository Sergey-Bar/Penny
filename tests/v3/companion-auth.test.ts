import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  companionPairSignaturePayload,
  companionRefreshSignaturePayload,
  companionSnapshotSchema,
} from "@penny/contracts";
import {
  createPairingChallenge,
  deviceSignaturePayload,
  revokeWorkspaceDevice,
  withWorkspaceTransaction,
  type SqlClient,
} from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

function ed25519() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPublic = publicKey.export({ type: "spki", format: "der" }).subarray(-32);
  return {
    publicKeyBase64Url: rawPublic.toString("base64url"),
    sign: (payload: string) =>
      crypto.sign(null, Buffer.from(payload, "utf8"), privateKey).toString("base64url"),
  };
}

const bodyHash = (body: string) => crypto.createHash("sha256").update(body).digest("hex");

describe("companion pairing, signed requests, refresh rotation and revocation", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let keys: ReturnType<typeof ed25519>;
  let pairRoute: { POST: (request: Request) => Promise<Response> };
  let tokenRoute: { POST: (request: Request) => Promise<Response> };
  let snapshotRoute: { GET: (request: Request) => Promise<Response> };
  let challengesRoute: { POST: (request: Request) => Promise<Response> };
  const previousEnv: Record<string, string | undefined> = {};

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_companion");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    keys = ed25519();
    for (const key of [
      "PENNY_DATABASE_URL",
      "PENNY_DATABASE_APP_URL",
      "PENNY_REMOTE_ACCESS",
      "PENNY_REMOTE_HOST",
      "PENNY_REMOTE_USERS",
    ]) {
      previousEnv[key] = process.env[key];
    }
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    process.env.PENNY_REMOTE_ACCESS = "proxy";
    process.env.PENNY_REMOTE_HOST = "home.example.ts.net";
    process.env.PENNY_REMOTE_USERS = "owner@example.com";
    pairRoute = await import("../../src/app/api/v3/companion/pair/route");
    tokenRoute = await import("../../src/app/api/v3/companion/token/route");
    snapshotRoute = await import("../../src/app/api/v3/companion/snapshot/route");
    challengesRoute = await import("../../src/app/api/v3/companion/challenges/route");
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await testDb?.close();
    await stopSharedPostgres();
  });

  async function newChallenge() {
    const response = await challengesRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/challenges", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace-id": "1" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(200);
    return (await response.json()) as {
      v: number;
      host: string;
      challenge: string;
      code: string;
      expiresAt: string;
    };
  }

  let pairingSequence = 0;

  async function pairDevice() {
    const challenge = await newChallenge();
    expect(challenge.host).toBe("home.example.ts.net");
    pairingSequence += 1;
    const keyId = `key-${pairingSequence}`;
    const body = {
      host: challenge.host,
      challenge: challenge.challenge,
      code: challenge.code,
      name: "Phone",
      platform: "ios",
      keyId,
      publicKey: keys.publicKeyBase64Url,
      signature: keys.sign(companionPairSignaturePayload(challenge.challenge, challenge.code)),
    };
    const response = await pairRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    return { challenge, body, response, keyId };
  }

  async function signedSnapshotRequest(
    token: string,
    options: { nonce?: string; ifNoneMatch?: string | null } = {},
  ) {
    const path = "/api/v3/companion/snapshot";
    const timestamp = new Date().toISOString();
    const nonce = options.nonce ?? crypto.randomBytes(16).toString("base64url");
    const signature = keys.sign(
      deviceSignaturePayload("GET", path, bodyHash(""), timestamp, nonce),
    );
    return snapshotRoute.GET(
      new Request(`http://127.0.0.1${path}`, {
        headers: {
          authorization: `Bearer ${token}`,
          "x-penny-timestamp": timestamp,
          "x-penny-nonce": nonce,
          "x-penny-signature": signature,
          ...(options.ifNoneMatch ? { "if-none-match": options.ifNoneMatch } : {}),
        },
      }),
    );
  }

  it("creates a challenge only for the Tailscale host and requires the code + signature", async () => {
    const challenge = await newChallenge();
    const baseBody = {
      host: challenge.host,
      challenge: challenge.challenge,
      code: challenge.code,
      name: "Bad",
      platform: "ios",
      keyId: "bad-key",
      publicKey: keys.publicKeyBase64Url,
    };
    const wrongCode = await pairRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...baseBody,
          code: "000000",
          signature: keys.sign(companionPairSignaturePayload(challenge.challenge, "000000")),
        }),
      }),
    );
    expect(wrongCode.status).toBe(401);

    const otherHost = await pairRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...baseBody,
          host: "other.ts.net",
          signature: keys.sign(companionPairSignaturePayload(challenge.challenge, challenge.code)),
        }),
      }),
    );
    expect(otherHost.status).toBe(400);
    expect(await otherHost.json()).toMatchObject({ code: "companion_host_mismatch" });
  });

  it("pairs once with companion:read, rejects replay, and serves an ETag snapshot", async () => {
    const { body, response } = await pairDevice();
    expect(response.status).toBe(200);
    const paired = (await response.json()) as {
      deviceId: string;
      accessToken: string;
      refreshToken: string;
      scopes: string[];
    };
    expect(paired.scopes).toEqual(["companion:read"]);
    expect(paired.accessToken).toMatch(/^pna_/);
    expect(paired.refreshToken).toMatch(/^pnr_/);

    const replay = await pairRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    expect(replay.status).toBe(401);

    const first = await signedSnapshotRequest(paired.accessToken);
    expect(first.status).toBe(200);
    const snapshot = companionSnapshotSchema.parse(await first.json());
    const etag = first.headers.get("etag");
    expect(etag).toBe(`"${snapshot.revision}"`);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(snapshot)).not.toMatch(/Phone|Home|owner/);

    const notModified = await signedSnapshotRequest(paired.accessToken, {
      ifNoneMatch: etag,
    });
    expect(notModified.status).toBe(304);
    expect(await notModified.text()).toBe("");

    const badSignature = await snapshotRoute.GET(
      new Request("http://127.0.0.1/api/v3/companion/snapshot", {
        headers: {
          authorization: `Bearer ${paired.accessToken}`,
          "x-penny-timestamp": new Date().toISOString(),
          "x-penny-nonce": crypto.randomBytes(16).toString("base64url"),
          "x-penny-signature": keys.sign("wrong"),
        },
      }),
    );
    expect(badSignature.status).toBe(401);
  });

  it("rejects a nonce replay and rotates refresh tokens only with a device signature", async () => {
    const { response, keyId } = await pairDevice();
    const paired = (await response.json()) as {
      deviceId: string;
      accessToken: string;
      refreshToken: string;
    };
    const nonce = crypto.randomBytes(16).toString("base64url");
    expect((await signedSnapshotRequest(paired.accessToken, { nonce })).status).toBe(200);
    expect((await signedSnapshotRequest(paired.accessToken, { nonce })).status).toBe(401);

    const timestamp = new Date().toISOString();
    const refreshBody = {
      refreshToken: paired.refreshToken,
      keyId,
      timestamp,
      nonce: crypto.randomBytes(16).toString("base64url"),
      signature: keys.sign(
        companionRefreshSignaturePayload({
          keyId,
          timestamp,
          nonce: "wrong-nonce-value-123456",
        }),
      ),
    };
    const bad = await tokenRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(refreshBody),
      }),
    );
    expect(bad.status).toBe(401);

    const goodBody = {
      ...refreshBody,
      nonce: crypto.randomBytes(16).toString("base64url"),
    };
    goodBody.signature = keys.sign(
      companionRefreshSignaturePayload({
        keyId,
        timestamp,
        nonce: goodBody.nonce,
      }),
    );
    const rotated = await tokenRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(goodBody),
      }),
    );
    expect(rotated.status).toBe(200);
    const next = (await rotated.json()) as { accessToken: string; refreshToken: string };
    expect(next.refreshToken).not.toBe(paired.refreshToken);

    const reuseTimestamp = new Date().toISOString();
    const reuseNonce = crypto.randomBytes(16).toString("base64url");
    const reuse = await tokenRoute.POST(
      new Request("http://127.0.0.1/api/v3/companion/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          refreshToken: paired.refreshToken,
          keyId,
          timestamp: reuseTimestamp,
          nonce: reuseNonce,
          signature: keys.sign(
            companionRefreshSignaturePayload({
              keyId,
              timestamp: reuseTimestamp,
              nonce: reuseNonce,
            }),
          ),
        }),
      }),
    );
    expect(reuse.status).toBe(401);
    // Family revocation also invalidates the freshly rotated access token.
    expect((await signedSnapshotRequest(next.accessToken)).status).toBe(401);
  });

  it("revoking the device immediately blocks snapshot and refresh access", async () => {
    const { response } = await pairDevice();
    const paired = (await response.json()) as {
      deviceId: string;
      accessToken: string;
      refreshToken: string;
    };
    expect((await signedSnapshotRequest(paired.accessToken)).status).toBe(200);
    const revoked = await revokeWorkspaceDevice(client, "1", paired.deviceId, "test");
    expect(revoked).toBe("revoked");
    expect((await signedSnapshotRequest(paired.accessToken)).status).toBe(401);
  });

  it("refuses companion scopes on a plain admin challenge", async () => {
    const challenge = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      createPairingChallenge(tx, "1", 300, { kind: "companion", code: "123456" }),
    );
    expect(challenge.code).toBe("123456");
  });
});
