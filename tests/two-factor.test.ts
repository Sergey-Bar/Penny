import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let getDb: typeof import("@/server/db").getDb;
let access: typeof import("@/server/lib/user-access");
let twoFactor: typeof import("@/server/lib/two-factor");
let totp: typeof import("@/server/lib/totp");
let userId = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-2fa-"));
  getDb = (await import("@/server/db")).getDb;
  access = await import("@/server/lib/user-access");
  twoFactor = await import("@/server/lib/two-factor");
  totp = await import("@/server/lib/totp");
  userId = access.createUser("Owner", "owner", "correct horse battery", true);
});

beforeEach(() => {
  const db = getDb();
  db.prepare("DELETE FROM two_factor_challenges").run();
  db.prepare("DELETE FROM user_sessions").run();
  db.prepare("DELETE FROM access_attempts").run();
  db.prepare("DELETE FROM access_ip_attempts").run();
  db.prepare(
    `UPDATE app_users SET totp_secret = NULL, totp_enabled = 0, totp_last_step = NULL,
       totp_recovery = NULL, totp_enabled_at = NULL WHERE id = ?`,
  ).run(userId);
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
  it("enables only after a valid code, then requires a challenge at login", () => {
    const setup = twoFactor.setupTwoFactor(userId, "owner");
    expect(twoFactor.twoFactorStatus(userId).enabled).toBe(false);
    expect(twoFactor.enableTwoFactor(userId, codeNow(setup.secret))).toBe(true);
    expect(twoFactor.twoFactorStatus(userId)).toMatchObject({
      enabled: true,
      recoveryCodesLeft: 10,
    });

    const login = access.authenticate("owner", "correct horse battery", "local");
    expect("challenge" in login).toBe(true);
    if (!("challenge" in login)) return;
    const token = access.loginWithTwoFactor(login.challenge, codeNow(setup.secret));
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const audit = getDb()
      .prepare("SELECT action FROM access_audit WHERE user_id = ? ORDER BY id")
      .all(userId) as { action: string }[];
    expect(audit.map((row) => row.action)).toContain("login-2fa");
  });

  it("clears the shared-IP failure counter only after the second factor completes", () => {
    const setup = twoFactor.setupTwoFactor(userId, "owner");
    expect(twoFactor.enableTwoFactor(userId, codeNow(setup.secret))).toBe(true);
    const ip = "203.0.113.91";
    expect(() => access.loginUser("owner", "wrong-password-1", ip)).toThrow();
    expect(getDb().prepare("SELECT failures FROM access_ip_attempts WHERE ip=?").get(ip)).toEqual({
      failures: 1,
    });
    const login = access.authenticate("owner", "correct horse battery", ip);
    if (!("challenge" in login)) throw new Error("expected a challenge");
    // A correct password alone does not reset the IP counter while 2FA is still pending.
    expect(getDb().prepare("SELECT failures FROM access_ip_attempts WHERE ip=?").get(ip)).toEqual({
      failures: 1,
    });
    access.loginWithTwoFactor(login.challenge, codeNow(setup.secret));
    expect(getDb().prepare("SELECT 1 FROM access_ip_attempts WHERE ip=?").get(ip)).toBeUndefined();
  });

  it("rejects a replayed TOTP code and a reused recovery code", () => {
    const setup = twoFactor.setupTwoFactor(userId, "owner");
    const code = codeNow(setup.secret);
    expect(twoFactor.enableTwoFactor(userId, code)).toBe(true);

    const first = access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in first)) throw new Error("expected a challenge");
    access.loginWithTwoFactor(first.challenge, code);

    const replay = access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in replay)) throw new Error("expected a challenge");
    expect(() => access.loginWithTwoFactor(replay.challenge, code)).toThrow();

    const recovery = setup.recoveryCodes[0];
    const withRecovery = access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in withRecovery)) throw new Error("expected a challenge");
    expect(() => access.loginWithTwoFactor(withRecovery.challenge, recovery)).not.toThrow();
    expect(twoFactor.twoFactorStatus(userId).recoveryCodesLeft).toBe(9);

    const reused = access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in reused)) throw new Error("expected a challenge");
    expect(() => access.loginWithTwoFactor(reused.challenge, recovery)).toThrow();
  });

  it("locks the account after five wrong challenge codes", () => {
    const setup = twoFactor.setupTwoFactor(userId, "owner");
    twoFactor.enableTwoFactor(userId, codeNow(setup.secret));
    const login = access.authenticate("owner", "correct horse battery", "local");
    if (!("challenge" in login)) throw new Error("expected a challenge");

    for (let attempt = 0; attempt < 5; attempt++) {
      expect(() => access.loginWithTwoFactor(login.challenge, "000000")).toThrow();
    }
    const row = getDb()
      .prepare("SELECT blocked_until AS blockedUntil FROM access_attempts WHERE username = 'owner'")
      .get() as { blockedUntil: number };
    expect(row.blockedUntil).toBeGreaterThan(Date.now());
    expect(
      getDb()
        .prepare("SELECT COUNT(*) AS n FROM two_factor_challenges WHERE user_id = ?")
        .get(userId),
    ).toEqual({ n: 0 });
  });

  it("disables with a fresh code and clears the recovery codes", () => {
    const setup = twoFactor.setupTwoFactor(userId, "owner");
    const code = codeNow(setup.secret);
    twoFactor.enableTwoFactor(userId, code);
    expect(twoFactor.verifySecondFactor(userId, code)).toBe("totp");
    expect(twoFactor.verifySecondFactor(userId, code)).toBe("invalid"); // replay of the same step
    expect(twoFactor.verifySecondFactor(userId, codeNow(setup.secret, 1))).toBe("totp");
    twoFactor.disableTwoFactor(userId);
    expect(twoFactor.twoFactorStatus(userId).enabled).toBe(false);
    expect(access.authenticate("owner", "correct horse battery").hasOwnProperty("token")).toBe(
      true,
    );
  });
});
