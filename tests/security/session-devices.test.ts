import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "../v3/helpers/postgres";
import {
  USER_COOKIE,
  createUser,
  listUserSessions,
  newSession,
  revokeOtherSessions,
  revokeUserSession,
} from "@/server/lib/user-access";

let testDb: TestDatabase;
let userId = 0;
let tokenA = "";
let tokenB = "";
const user = () => ({ id: userId, name: "Owner", username: "owner", isAdmin: true });
const request = (token: string) =>
  new Request("http://localhost/api/access/sessions", {
    headers: { cookie: `${USER_COOKIE}=${token}` },
  });

beforeAll(async () => {
  testDb = await createTestDatabase("penny_session_devices");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM user_sessions");
  await testDb.owner.query("DELETE FROM access_audit");
  await testDb.owner.query("DELETE FROM app_users");
  userId = await createUser("Owner", "owner", "a-long-owner-password", true);
  tokenA = await newSession(userId, { ip: "10.0.0.1", userAgent: "Laptop" });
  tokenB = await newSession(userId, { ip: "10.0.0.2", userAgent: "Phone" });
});

describe("device sessions", () => {
  it("lists only this user's sessions and marks the current one", async () => {
    const sessions = await listUserSessions(request(tokenA), user());
    expect(sessions).toHaveLength(2);
    expect(sessions.find((session) => session.current)).toMatchObject({
      ip: "10.0.0.1",
      userAgent: "Laptop",
    });
  });

  it("revokes one device immediately and keeps the other", async () => {
    const other = (await listUserSessions(request(tokenA), user())).find(
      (session) => !session.current,
    )!;
    expect(await revokeUserSession(request(tokenA), user(), other.id)).toEqual({
      removed: true,
      wasCurrent: false,
    });
    expect(await listUserSessions(request(tokenA), user())).toHaveLength(1);
  });

  it("can revoke the current device", async () => {
    const current = (await listUserSessions(request(tokenB), user())).find(
      (session) => session.current,
    )!;
    expect(await revokeUserSession(request(tokenB), user(), current.id)).toEqual({
      removed: true,
      wasCurrent: true,
    });
    expect(await listUserSessions(request(tokenA), user())).toHaveLength(1);
  });

  it("can revoke all other devices", async () => {
    expect(await revokeOtherSessions(request(tokenA), user())).toBe(1);
    expect(await listUserSessions(request(tokenA), user())).toHaveLength(1);
  });

  it("raises one new-device alert per fingerprint, not for a repeat", async () => {
    const alerts = async () =>
      (
        await testDb.owner.all<{ action: string }>(
          "SELECT action FROM access_audit WHERE user_id = $1 AND action = 'login-new-device'",
          [userId],
        )
      ).length;
    expect(await alerts()).toBe(2);
    await newSession(userId, { ip: "10.0.0.1", userAgent: "Laptop" });
    expect(await alerts()).toBe(2);
    await newSession(userId, { ip: "10.0.0.3", userAgent: "Tablet" });
    expect(await alerts()).toBe(3);
  });

  it("records a revoke alert for one device and for revoke-others", async () => {
    const other = (await listUserSessions(request(tokenA), user())).find(
      (session) => !session.current,
    )!;
    await revokeUserSession(request(tokenA), user(), other.id);
    await newSession(userId, { ip: "10.0.0.4", userAgent: "Desktop" });
    await revokeOtherSessions(request(tokenA), user());

    const actions = (
      await testDb.owner.all<{ action: string }>(
        "SELECT action FROM access_audit WHERE user_id = $1 ORDER BY id",
        [userId],
      )
    ).map((row) => row.action);
    expect(actions).toContain("session-revoked");
    expect(actions).toContain("sessions-revoked-others");
  });
});
