import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import {
  USER_COOKIE,
  createUser,
  listUserSessions,
  newSession,
  revokeOtherSessions,
  revokeUserSession,
} from "@/server/lib/user-access";

let userId: number;
let tokenA: string;
let tokenB: string;
const user = () => ({ id: userId, name: "Owner", username: "owner", isAdmin: true });
const request = (token: string) =>
  new Request("http://localhost/api/access/sessions", {
    headers: { cookie: `${USER_COOKIE}=${token}` },
  });

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys=ON");
  holder.db.prepare("DELETE FROM user_sessions").run();
  holder.db.prepare("DELETE FROM app_users").run();
  userId = createUser("Owner", "owner", "a-long-owner-password", true);
  tokenA = newSession(userId, { ip: "10.0.0.1", userAgent: "Laptop" });
  tokenB = newSession(userId, { ip: "10.0.0.2", userAgent: "Phone" });
});
afterEach(() => holder.db.close());

describe("device sessions", () => {
  it("lists only this user's sessions and marks the current one", () => {
    const sessions = listUserSessions(request(tokenA), user());
    expect(sessions).toHaveLength(2);
    expect(sessions.find((session) => session.current)).toMatchObject({
      ip: "10.0.0.1",
      userAgent: "Laptop",
    });
  });

  it("revokes one device immediately and keeps the other", () => {
    const other = listUserSessions(request(tokenA), user()).find((session) => !session.current)!;
    expect(revokeUserSession(request(tokenA), user(), other.id)).toEqual({
      removed: true,
      wasCurrent: false,
    });
    expect(listUserSessions(request(tokenA), user())).toHaveLength(1);
  });

  it("can revoke the current device", () => {
    const current = listUserSessions(request(tokenB), user()).find((session) => session.current)!;
    expect(revokeUserSession(request(tokenB), user(), current.id)).toEqual({
      removed: true,
      wasCurrent: true,
    });
    expect(listUserSessions(request(tokenA), user())).toHaveLength(1);
  });

  it("can revoke all other devices", () => {
    expect(revokeOtherSessions(request(tokenA), user())).toBe(1);
    expect(listUserSessions(request(tokenA), user())).toHaveLength(1);
  });

  it("raises one new-device alert per fingerprint, not for a repeat", () => {
    const alerts = () =>
      holder.db
        .prepare(
          "SELECT action FROM access_audit WHERE user_id = ? AND action = 'login-new-device'",
        )
        .all(userId).length;
    expect(alerts()).toBe(2);
    newSession(userId, { ip: "10.0.0.1", userAgent: "Laptop" });
    expect(alerts()).toBe(2);
    newSession(userId, { ip: "10.0.0.3", userAgent: "Tablet" });
    expect(alerts()).toBe(3);
  });

  it("records a revoke alert for one device and for revoke-others", () => {
    const other = listUserSessions(request(tokenA), user()).find((session) => !session.current)!;
    revokeUserSession(request(tokenA), user(), other.id);
    newSession(userId, { ip: "10.0.0.4", userAgent: "Desktop" });
    revokeOtherSessions(request(tokenA), user());

    const actions = (
      holder.db
        .prepare("SELECT action FROM access_audit WHERE user_id = ? ORDER BY id")
        .all(userId) as { action: string }[]
    ).map((row) => row.action);
    expect(actions).toContain("session-revoked");
    expect(actions).toContain("sessions-revoked-others");
  });
});
