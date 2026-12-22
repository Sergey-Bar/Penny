import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  cookies: vi.fn(),
  redirect: vi.fn((target: string) => {
    throw new Error(`redirect:${target}`);
  }),
  isV3PostgresAuthMode: vi.fn(),
  cookieToken: vi.fn(),
  v3Database: vi.fn(),
  accessEnabledInPostgres: vi.fn(),
  currentPlatformUser: vi.fn(),
  defaultPlatformWorkspace: vi.fn(),
  platformMembershipRole: vi.fn(),
  currentUser: vi.fn(),
  defaultWorkspace: vi.fn(),
  membership: vi.fn(),
  chooseWorkspaceId: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers, cookies: mocks.cookies }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/server/v3/auth/proxy-auth", () => ({
  isV3PostgresAuthMode: mocks.isV3PostgresAuthMode,
  cookieToken: mocks.cookieToken,
}));
vi.mock("@/server/v3/db", () => ({ v3Database: mocks.v3Database }));
vi.mock("@/server/lib/user-access", () => ({
  currentUser: mocks.currentUser,
  defaultWorkspace: mocks.defaultWorkspace,
  membership: mocks.membership,
}));
vi.mock("@penny/db", () => ({
  accessEnabledInPostgres: mocks.accessEnabledInPostgres,
  currentPlatformUser: mocks.currentPlatformUser,
  defaultPlatformWorkspace: mocks.defaultPlatformWorkspace,
  platformMembershipRole: mocks.platformMembershipRole,
  chooseWorkspaceId: mocks.chooseWorkspaceId,
}));

import { pageAccess, pageWorkspaceId } from "@/server/v3/page-workspace";

function headers(map: Record<string, string> = {}) {
  return new Headers(map);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.headers.mockResolvedValue(headers());
  mocks.cookies.mockResolvedValue({ get: () => undefined });
  mocks.isV3PostgresAuthMode.mockReturnValue(true);
  mocks.v3Database.mockReturnValue({});
  mocks.accessEnabledInPostgres.mockResolvedValue(false);
  mocks.cookieToken.mockReturnValue(null);
  mocks.currentPlatformUser.mockResolvedValue(null);
  mocks.defaultPlatformWorkspace.mockResolvedValue("1");
  mocks.platformMembershipRole.mockResolvedValue(null);
  process.env.PENNY_WORKSPACE_ID = "1";
});

describe("v3 page access resolution", () => {
  it("falls back to the configured workspace as admin when PostgreSQL is absent or auth is off", async () => {
    mocks.v3Database.mockReturnValue(null);
    await expect(pageAccess()).resolves.toMatchObject({
      workspaceId: "1",
      role: "admin",
      isAdmin: true,
      user: null,
    });
    mocks.v3Database.mockReturnValue({});
    mocks.cookies.mockResolvedValue({ get: () => ({ value: "7" }) });
    await expect(pageWorkspaceId()).resolves.toBe("7");
    mocks.cookies.mockResolvedValue({ get: () => ({ value: "not-a-number" }) });
    expect((await pageAccess()).workspaceId).toBe("1");
    const previous = process.env.PENNY_WORKSPACE_ID;
    delete process.env.PENNY_WORKSPACE_ID;
    try {
      expect((await pageAccess()).workspaceId).toBe("1");
    } finally {
      process.env.PENNY_WORKSPACE_ID = previous;
    }
  });

  it("redirects to /access when auth is on and no session exists", async () => {
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    await expect(pageAccess()).rejects.toThrow("redirect:/access");
    expect(mocks.redirect).toHaveBeenCalledWith("/access");

    // No token means no session lookup at all.
    mocks.redirect.mockClear();
    mocks.currentPlatformUser.mockClear();
    mocks.cookieToken.mockReturnValue(null);
    await expect(pageAccess()).rejects.toThrow("redirect:/access");
    expect(mocks.currentPlatformUser).not.toHaveBeenCalled();
  });

  it("marks a platform admin whose workspace role is not admin as non-admin for the page", async () => {
    const user = { id: 9, name: "Admin", username: "admin", isAdmin: true };
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    mocks.currentPlatformUser.mockResolvedValue({ user });
    mocks.headers.mockResolvedValue(headers({ "x-workspace-id": "5" }));
    mocks.platformMembershipRole.mockResolvedValue("editor");
    await expect(pageAccess()).resolves.toMatchObject({
      workspaceId: "5",
      role: "editor",
      isAdmin: false,
    });
  });

  it("redirects when neither the requested nor the default workspace has a membership", async () => {
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    mocks.currentPlatformUser.mockResolvedValue({
      user: { id: 10, name: "Nobody", username: "nobody", isAdmin: false },
    });
    mocks.headers.mockResolvedValue(headers({ "x-workspace-id": "5" }));
    mocks.platformMembershipRole.mockResolvedValue(null);
    mocks.defaultPlatformWorkspace.mockResolvedValue(null);
    await expect(pageAccess()).rejects.toThrow("redirect:/access");
  });

  it("uses the header workspace and returns the platform admin role", async () => {
    const user = { id: 1, name: "Owner", username: "owner", isAdmin: true };
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    mocks.currentPlatformUser.mockResolvedValue({ user });
    mocks.headers.mockResolvedValue(headers({ "x-workspace-id": "5" }));
    mocks.platformMembershipRole.mockResolvedValue("admin");
    await expect(pageAccess()).resolves.toEqual({
      workspaceId: "5",
      role: "admin",
      isAdmin: true,
      user,
    });
    expect(mocks.platformMembershipRole).toHaveBeenCalledWith({}, user, "5");
  });

  it("uses the cookie workspace and keeps non-admin members as viewers or editors", async () => {
    const user = { id: 2, name: "Member", username: "member", isAdmin: false };
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    mocks.currentPlatformUser.mockResolvedValue({ user });
    mocks.cookies.mockResolvedValue({ get: () => ({ value: "3" }) });
    mocks.platformMembershipRole.mockImplementation(async (_db, _user, ws) =>
      ws === "3" ? "editor" : null,
    );
    await expect(pageAccess()).resolves.toEqual({
      workspaceId: "3",
      role: "editor",
      isAdmin: false,
      user,
    });
  });

  it("falls back to the default workspace when the requested one is not a membership", async () => {
    const user = { id: 3, name: "Viewer", username: "viewer", isAdmin: false };
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    mocks.currentPlatformUser.mockResolvedValue({ user });
    mocks.headers.mockResolvedValue(headers({ "x-workspace-id": "9" }));
    mocks.defaultPlatformWorkspace.mockResolvedValue("2");
    mocks.platformMembershipRole.mockImplementation(async (_db, _user, ws) =>
      ws === "2" ? "viewer" : null,
    );
    await expect(pageAccess()).resolves.toEqual({
      workspaceId: "2",
      role: "viewer",
      isAdmin: false,
      user,
    });
  });

  it("redirects when a signed-in user belongs to no workspace", async () => {
    mocks.accessEnabledInPostgres.mockResolvedValue(true);
    mocks.cookieToken.mockReturnValue("token");
    mocks.currentPlatformUser.mockResolvedValue({
      user: { id: 4, name: "None", username: "none", isAdmin: true },
    });
    mocks.platformMembershipRole.mockResolvedValue(null);
    await expect(pageAccess()).rejects.toThrow("redirect:/access");
  });

  it("keeps the v2.2 SQLite path available when not in v3 mode", async () => {
    mocks.isV3PostgresAuthMode.mockReturnValue(false);
    const user = { id: 1, name: "Owner", username: "owner", isAdmin: true };
    mocks.currentUser.mockReturnValue(user);
    mocks.defaultWorkspace.mockReturnValue(1);
    mocks.membership.mockReturnValue("admin");
    mocks.chooseWorkspaceId.mockReturnValue(1);
    await expect(pageAccess()).resolves.toEqual({
      workspaceId: "1",
      role: "admin",
      isAdmin: true,
      user,
    });

    // A non-admin legacy user gets their membership role, or viewer when membership is missing.
    const member = { id: 2, name: "Member", username: "member", isAdmin: false };
    mocks.currentUser.mockReturnValue(member);
    mocks.membership.mockReturnValueOnce("editor").mockReturnValueOnce(null);
    await expect(pageAccess()).resolves.toMatchObject({ role: "editor", isAdmin: false });
    await expect(pageAccess()).resolves.toMatchObject({ role: "viewer", isAdmin: false });

    // No legacy user: admin fallback, no defaultWorkspace and isMember always false.
    mocks.currentUser.mockReturnValue(null);
    mocks.chooseWorkspaceId.mockImplementation(
      (input: { isMember: (ws: number) => boolean; defaultWorkspace: number | null }) => {
        expect(input.isMember(1)).toBe(false);
        expect(input.defaultWorkspace).toBeNull();
        return 1;
      },
    );
    await expect(pageAccess()).resolves.toMatchObject({
      role: "admin",
      isAdmin: false,
      user: null,
    });
  });
});
