import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes, scryptSync } from "node:crypto";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "../v3/helpers/postgres";

let testDb: TestDatabase;
let createUser: typeof import("@/server/lib/user-access").createUser;
let loginUser: typeof import("@/server/lib/user-access").loginUser;

function legacyHash(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

async function storedHash(id: number): Promise<string> {
  return (await testDb.owner.get<{ password_hash: string }>(
    "SELECT password_hash FROM app_users WHERE id = $1",
    [id],
  ))!.password_hash;
}

function hashFormat(stored: string) {
  const [scheme, cost, salt, hash] = stored.split("$");
  return { scheme, cost, salt, hash };
}

async function statusOf(fn: () => Promise<unknown>): Promise<number | undefined> {
  try {
    await fn();
    return undefined;
  } catch (error) {
    return (error as { status?: number }).status;
  }
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_rehash_login");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const access = await import("@/server/lib/user-access");
  createUser = access.createUser;
  loginUser = access.loginUser;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM rate_limit_buckets");
  await testDb.owner.query("DELETE FROM access_attempts");
  await testDb.owner.query("DELETE FROM access_ip_attempts");
  await testDb.owner.query("DELETE FROM user_sessions");
  await testDb.owner.query("DELETE FROM access_audit");
  await testDb.owner.query("DELETE FROM app_users");
});

describe("rehash on login", () => {
  it("writes new passwords at the new scrypt cost with a versioned format", async () => {
    const id = await createUser("Owner", "hash-owner", "a-long-owner-password", true);
    const stored = hashFormat(await storedHash(id));
    expect(stored.scheme).toBe("scrypt");
    expect(stored.cost).toBe("17");
    expect(stored.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(stored.hash).toMatch(/^[0-9a-f]{128}$/);
  });

  it("upgrades a legacy hash only after a successful login", async () => {
    const id = await createUser("Owner", "legacy-owner", "a-long-owner-password", true);
    const legacy = legacyHash("a-long-owner-password");
    await testDb.owner.query("UPDATE app_users SET password_hash = $1 WHERE id = $2", [legacy, id]);

    await expect(loginUser("legacy-owner", "wrong-password-1", "10.0.0.1")).rejects.toThrow();
    expect(await storedHash(id)).toBe(legacy);

    await loginUser("legacy-owner", "a-long-owner-password", "10.0.0.1");
    expect(hashFormat(await storedHash(id))).toMatchObject({ scheme: "scrypt", cost: "17" });
    await expect(
      loginUser("legacy-owner", "a-long-owner-password", "10.0.0.1"),
    ).resolves.toBeTruthy();
  });
});

describe("per-IP login limit", () => {
  it("locks the user and the address after repeated failures", async () => {
    await createUser("Owner", "ip-owner", "a-long-owner-password", true);
    for (let i = 0; i < 5; i++) {
      await expect(loginUser("ip-owner", "wrong-password-1", "203.0.113.7")).rejects.toThrow();
    }
    expect(await statusOf(() => loginUser("ip-owner", "wrong-password-1", "203.0.113.7"))).toBe(
      429,
    );
    expect(
      await statusOf(() => loginUser("ip-owner", "a-long-owner-password", "203.0.113.7")),
    ).toBe(429);
    expect(
      await statusOf(() => loginUser("ip-owner", "a-long-owner-password", "198.51.100.9")),
    ).toBe(429);
  });

  it("keeps the legacy username bucket when no address is supplied", async () => {
    await createUser("Owner", "no-ip-owner", "a-long-owner-password", true);
    await testDb.owner.query(
      "INSERT INTO access_attempts (username, failures, blocked_until) VALUES ($1, 5, $2)",
      ["no-ip-owner", Math.floor(Date.now() / 1000) + 60],
    );
    expect(await statusOf(() => loginUser("no-ip-owner", "a-long-owner-password"))).toBe(429);
    await testDb.owner.query("DELETE FROM access_attempts WHERE username = $1", ["no-ip-owner"]);
    await expect(loginUser("no-ip-owner", "a-long-owner-password")).resolves.toBeTruthy();
  });
});
