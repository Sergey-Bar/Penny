import { describe, expect, it, vi } from "vitest";

const policy = vi.hoisted(() => ({ chooseWorkspaceId: vi.fn(() => 1) }));
const users = vi.hoisted(() => ({
  currentUser: vi.fn(() => null),
  defaultWorkspace: vi.fn(() => 1),
  membership: vi.fn(() => null),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "3" }) }),
  headers: async () => new Headers(),
}));
vi.mock("@penny/db", () => policy);
vi.mock("@/server/lib/user-access", () => users);

import { pageWorkspaceId } from "@/server/v3/page-workspace";

describe("pageWorkspaceId", () => {
  it("passes the cookie, env, user and membership into the policy", async () => {
    expect(await pageWorkspaceId()).toBe("1");
    expect(policy.chooseWorkspaceId).toHaveBeenCalledWith({
      cookie: 3,
      env: expect.any(Number),
      defaultWorkspace: null,
      hasUser: false,
      isAdmin: false,
      isMember: expect.any(Function),
    });
    const input = policy.chooseWorkspaceId.mock.calls[0]?.[0] as {
      isMember: (workspace: number) => boolean;
    };
    expect(input.isMember(3)).toBe(false);
  });
});
