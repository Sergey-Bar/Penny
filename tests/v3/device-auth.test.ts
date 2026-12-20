import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ACCESS_TOKEN_PATTERN,
  REFRESH_TOKEN_PATTERN,
  completeDevicePairing,
  createPairingChallenge,
  deviceSignaturePayload,
  rotateDeviceRefreshToken,
  verifyDeviceRequest,
  withWorkspaceTransaction,
  type SqlClient,
} from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

function ed25519() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPublic = publicKey.export({ type: "spki", format: "der" }).subarray(-32);
  return {
    publicKeyBase64: rawPublic.toString("base64"),
    sign: (payload: string) =>
      crypto.sign(null, Buffer.from(payload, "utf8"), privateKey).toString("base64url"),
  };
}

describe("device pairing and Ed25519 signed tokens", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let keys: ReturnType<typeof ed25519>;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_device");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    keys = ed25519();
  });

  afterAll(async () => {
    await testDb?.close();
    await stopSharedPostgres();
  });

  async function pairDevice() {
    return withWorkspaceTransaction(client, { workspaceId: "1" }, async (tx) => {
      const challenge = await createPairingChallenge(tx, "1", 300);
      return completeDevicePairing(tx, {
        workspaceId: "1",
        challenge: challenge.challenge,
        name: "Phone",
        platform: "ios",
        publicKey: keys.publicKeyBase64,
        keyId: `key-${crypto.randomUUID()}`,
        signature: keys.sign(challenge.challenge),
        scopes: ["sync:read", "sync:write"],
        accessTtlSeconds: 60,
        refreshTtlSeconds: 600,
      });
    });
  }

  it("pairs once with a valid signature and rejects replay or a bad signature", async () => {
    const challenge = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      createPairingChallenge(tx, "1", 300),
    );
    const bad = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      completeDevicePairing(tx, {
        workspaceId: "1",
        challenge: challenge.challenge,
        name: "Evil",
        platform: "web",
        publicKey: keys.publicKeyBase64,
        keyId: "key-1",
        signature: keys.sign("different"),
      }),
    ).catch((error) => error);
    expect(bad).toMatchObject({ name: "DomainError", status: 401 });

    const paired = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      completeDevicePairing(tx, {
        workspaceId: "1",
        challenge: challenge.challenge,
        name: "Phone",
        platform: "ios",
        publicKey: keys.publicKeyBase64,
        keyId: "key-1",
        signature: keys.sign(challenge.challenge),
      }),
    );
    expect(paired.accessToken).toMatch(ACCESS_TOKEN_PATTERN);
    expect(paired.refreshToken).toMatch(REFRESH_TOKEN_PATTERN);
    const replay = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      completeDevicePairing(tx, {
        workspaceId: "1",
        challenge: challenge.challenge,
        name: "Phone 2",
        platform: "ios",
        publicKey: keys.publicKeyBase64,
        keyId: "key-1",
        signature: keys.sign(challenge.challenge),
      }),
    ).catch((error) => error);
    expect(replay).toMatchObject({ name: "DomainError", status: 401 });
  });

  it("verifies signed requests and rejects bad signature, stale timestamp, wrong token or expired row", async () => {
    const paired = await pairDevice();
    const timestamp = new Date().toISOString();
    const bodyHash = crypto.createHash("sha256").update("{}").digest("hex");
    const payload = deviceSignaturePayload(
      "POST",
      "/api/v3/sync/conflicts/x/resolve",
      bodyHash,
      timestamp,
    );
    const verified = await verifyDeviceRequest(client, {
      accessToken: paired.accessToken,
      method: "POST",
      path: "/api/v3/sync/conflicts/x/resolve",
      bodyHash,
      timestamp,
      signature: keys.sign(payload),
    });
    expect(verified).toMatchObject({
      workspaceId: "1",
      deviceId: paired.deviceId,
      scopes: ["sync:read", "sync:write"],
    });

    await expect(
      verifyDeviceRequest(client, {
        accessToken: paired.accessToken,
        method: "POST",
        path: "/api/v3/sync/conflicts/x/resolve",
        bodyHash,
        timestamp,
        signature: keys.sign(payload.replace("POST", "GET")),
      }),
    ).rejects.toMatchObject({ status: 401 });

    const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await expect(
      verifyDeviceRequest(client, {
        accessToken: paired.accessToken,
        method: "POST",
        path: "/api/v3/sync/conflicts/x/resolve",
        bodyHash,
        timestamp: stale,
        signature: keys.sign(
          deviceSignaturePayload("POST", "/api/v3/sync/conflicts/x/resolve", bodyHash, stale),
        ),
      }),
    ).rejects.toMatchObject({ status: 401 });

    await expect(
      verifyDeviceRequest(client, {
        accessToken: `pna_${"x".repeat(43)}`,
        method: "GET",
        path: "/x",
        bodyHash,
        timestamp,
        signature: keys.sign(payload),
      }),
    ).rejects.toMatchObject({ status: 401 });

    await client.query(
      "UPDATE device_access_lookup SET expires_at = now() - interval '1 second' WHERE workspace_id = 1",
    );
    await expect(
      verifyDeviceRequest(client, {
        accessToken: paired.accessToken,
        method: "POST",
        path: "/api/v3/sync/conflicts/x/resolve",
        bodyHash,
        timestamp,
        signature: keys.sign(payload),
      }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("rotates refresh tokens and revokes the whole family on reuse", async () => {
    const paired = await pairDevice();
    const rotated = await rotateDeviceRefreshToken(client, {
      refreshToken: paired.refreshToken,
      accessTtlSeconds: 60,
      refreshTtlSeconds: 600,
    });
    expect(rotated.refreshToken).not.toBe(paired.refreshToken);
    expect(rotated.accessToken).not.toBe(paired.accessToken);
    expect(rotated.familyId).toBe(paired.familyId);

    const timestamp = new Date().toISOString();
    const bodyHash = "0".repeat(64);
    const payload = deviceSignaturePayload("GET", "/api/v3/accounts", bodyHash, timestamp);
    await expect(
      verifyDeviceRequest(client, {
        accessToken: rotated.accessToken,
        method: "GET",
        path: "/api/v3/accounts",
        bodyHash,
        timestamp,
        signature: keys.sign(payload),
      }),
    ).resolves.toMatchObject({ workspaceId: "1" });

    // Presenting the already-rotated refresh token is reuse: revoke family and fail closed.
    await expect(
      rotateDeviceRefreshToken(client, { refreshToken: paired.refreshToken }),
    ).rejects.toMatchObject({ status: 401 });

    await expect(
      verifyDeviceRequest(client, {
        accessToken: rotated.accessToken,
        method: "GET",
        path: "/api/v3/accounts",
        bodyHash,
        timestamp,
        signature: keys.sign(payload),
      }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      rotateDeviceRefreshToken(client, { refreshToken: rotated.refreshToken }),
    ).rejects.toMatchObject({ status: 401 });
  });
});
