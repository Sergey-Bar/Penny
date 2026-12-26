import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import {
  classifyProviderError,
  isProviderCoolingDown,
  providerHealth,
  recordProviderFailure,
  recordProviderSuccess,
} from "@/server/sync/provider-health";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let credentialId = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_provider_health");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT (id) DO NOTHING",
  );
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM provider_health");
  await testDb.owner.query("DELETE FROM bank_credentials");
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
     VALUES (1, 'leumi', 'Leumi', $1, $2, $3) RETURNING id::text AS id`,
    [Buffer.from([0]), Buffer.from([0]), Buffer.from([0])],
  );
  credentialId = Number(row!.id);
});

describe("provider health", () => {
  it("classifies the failure families the scheduler treats differently", () => {
    expect(classifyProviderError("Login failed: wrong password")).toBe("auth");
    expect(classifyProviderError("Waiting for the SMS verification code")).toBe("two_factor");
    expect(classifyProviderError("fetch failed ECONNRESET")).toBe("network");
    expect(classifyProviderError("Too many requests, try again later")).toBe("rate_limit");
    expect(classifyProviderError("the site layout changed")).toBe("site_changed");
    expect(classifyProviderError("operation timed out")).toBe("timeout");
    expect(classifyProviderError("something odd happened")).toBe("unknown");
  });

  it("cools down only auth, 2FA and site-change failures", async () => {
    await recordProviderFailure(1, credentialId, "auth");
    expect(await isProviderCoolingDown(1, credentialId)).toBe(true);
    await recordProviderFailure(1, credentialId, "network");
    expect((await providerHealth(1))[0]).toMatchObject({
      consecutiveFailures: 2,
      lastErrorCode: "network",
    });
    await recordProviderSuccess(1, credentialId);
    expect(await isProviderCoolingDown(1, credentialId)).toBe(false);
    expect((await providerHealth(1))[0]).toMatchObject({
      consecutiveFailures: 0,
      cooldownUntil: null,
      lastErrorCode: null,
    });
  });

  it("does not cool down transient failures", async () => {
    await recordProviderFailure(1, credentialId, "timeout");
    expect(await isProviderCoolingDown(1, credentialId)).toBe(false);
  });

  it("returns defaults when PostgreSQL is not configured", async () => {
    const url = process.env.PENNY_DATABASE_URL;
    const appUrl = process.env.PENNY_DATABASE_APP_URL;
    delete process.env.PENNY_DATABASE_URL;
    delete process.env.PENNY_DATABASE_APP_URL;
    try {
      expect(await isProviderCoolingDown(1, credentialId)).toBe(false);
      expect(await providerHealth(1)).toEqual([]);
      await expect(recordProviderFailure(1, credentialId, "auth")).resolves.toBeUndefined();
      await expect(recordProviderSuccess(1, credentialId)).resolves.toBeUndefined();
    } finally {
      if (url === undefined) delete process.env.PENNY_DATABASE_URL;
      else process.env.PENNY_DATABASE_URL = url;
      if (appUrl === undefined) delete process.env.PENNY_DATABASE_APP_URL;
      else process.env.PENNY_DATABASE_APP_URL = appUrl;
    }
  });
});
