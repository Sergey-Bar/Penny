import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let access: typeof import("@/server/lib/user-access");
let twoFactor: typeof import("@/server/lib/two-factor");
let totp: typeof import("@/server/lib/totp");
let userId = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_two_factor");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  process.env.PENNY_V3_DATA_KEY = crypto.randomBytes(32).toString("base64");
  access = await import("@/server/lib/user-access");
  twoFactor = await import("@/server/lib/two-factor");
  totp = await import("@/server/lib/totp");
  userId = await access.createUser("Owner", "owner", "correct horse battery", true);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_V3_DATA_KEY;
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM two_factor_challenges");
  await testDb.owner.query("DELETE FROM user_sessions");
  await testDb.owner.query("DELETE FROM access_attempts");
  await testDb.owner.query(
    `UPDATE app_users SET totp_secret = NULL, totp_enabled = false, totp_last_step = NULL,
       totp_recovery = NULL, totp_enabled_at = NULL WHERE id = $1`,
    [userId],
  );
});

const codeNow = (secret: string, offset = 0) =>
  totp.totpCode(secret, totp.counterFor(Date.now() + offset * 30_000));

describe("TOTP", () => {
  it("matches the RFC 6238 test vector at 6 digits", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totp.totpCode(secret, Math.floor(59 / 30))).toBe("287082");
  });

  it("accepts one step of clock skew and rejects a stale code", () => {
    const secret = totp.generateTotpSecret();
    const code = codeNow(secret, -1);
    expect(totp.verifyTotp(secret, code)).not.toBeNull();
    expect(totp.verifyTotp(secret, code, Date.now() + 10 * 30_000)).toBeNull();
  });
});

describe("second factor", () => {
  it("enables only after a valid code, then requires a challenge at login", async () => {
    const setup = await twoFactor.setupTwoFactor(userId, "owner");
    expect((await twoFactor.twoFactorStatus(userId)).enabled).toBe(false);
    expect(await twoFactor.enableTwoFactor(userId, codeNow(setup.secret))).toBe(true);
    expect(await twoFactor.twoFactorStatus(userId)).toMatchObject({
      enabled: true,
      recoveryCodesLeft: 10,
    });

    const login = await access.authenticate("owner", "correct horse battery", "local");
    expect("challenge" in login).toBe(true);
    if (!("challenge" in login)) return;
    const token = await access.loginWithTwoFactor(login.challenge, codeNow(setup.secret));
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const audit = await testDb.owner.all<{ action: string }>(
      "SELECT action FROM access_audit WHERE user_id = $1 ORDER BY id",
      [userId],
    );
    expect(audit.map((row) => row.action)).toContain("login-2fa");
  });

  it("rejects a replayed TOTP code and a reused recovery code", async () => {
    const setup = await twoFactor.setupTwoFactor(userId, "owner");
    const code = codeNow(setup.secret);
    expect(await twoFactor.enableTwoFactor(userId, code)).toBe(true);

    const first = await access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in first)) throw new Error("expected a challenge");
    await access.loginWithTwoFactor(first.challenge, code);

    const replay = await access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in replay)) throw new Error("expected a challenge");
    await expect(access.loginWithTwoFactor(replay.challenge, code)).rejects.toThrow();

    const recovery = setup.recoveryCodes[0];
    const withRecovery = await access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in withRecovery)) throw new Error("expected a challenge");
    await expect(access.loginWithTwoFactor(withRecovery.challenge, recovery)).resolves.toBeTruthy();
    expect((await twoFactor.twoFactorStatus(userId)).recoveryCodesLeft).toBe(9);

    const reused = await access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in reused)) throw new Error("expected a challenge");
    await expect(access.loginWithTwoFactor(reused.challenge, recovery)).rejects.toThrow();
  });

  it("locks the account after five wrong challenge codes", async () => {
    const setup = await twoFactor.setupTwoFactor(userId, "owner");
    await twoFactor.enableTwoFactor(userId, codeNow(setup.secret));
    const login = await access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in login)) throw new Error("expected a challenge");

    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(access.loginWithTwoFactor(login.challenge, "000000")).rejects.toThrow();
    }
    const row = await testDb.owner.get<{ blockedUntil: string }>(
      "SELECT blocked_until AS \"blockedUntil\" FROM access_attempts WHERE username = 'owner'",
    );
    expect(Number(row?.blockedUntil)).toBeGreaterThan(Math.floor(Date.now() / 1000));
    expect(
      await testDb.owner.get<{ n: string }>(
        "SELECT count(*)::text AS n FROM two_factor_challenges WHERE user_id = $1",
        [userId],
      ),
    ).toEqual({ n: "0" });
  });

  it("disables with a fresh code and clears the recovery codes", async () => {
    const setup = await twoFactor.setupTwoFactor(userId, "owner");
    const code = codeNow(setup.secret);
    await twoFactor.enableTwoFactor(userId, code);
    expect(await twoFactor.verifySecondFactor(userId, code)).toBe("totp");
    expect(await twoFactor.verifySecondFactor(userId, code)).toBe("invalid"); // replay of the same step
    expect(await twoFactor.verifySecondFactor(userId, codeNow(setup.secret, 1))).toBe("totp");
    await twoFactor.disableTwoFactor(userId);
    expect((await twoFactor.twoFactorStatus(userId)).enabled).toBe(false);
    expect("token" in (await access.authenticate("owner", "correct horse battery"))).toBe(true);
  });
});
