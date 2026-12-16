import { describe, expect, it, vi } from "vitest";

const users = vi.hoisted(() => ({
  currentUser: vi.fn(() => ({ isAdmin: false })),
  defaultWorkspace: vi.fn(() => 1),
  membership: vi.fn(() => null),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "3" }) }),
  headers: async () => new Headers(),
}));
vi.mock("@/server/lib/user-access", () => users);

import { pageWorkspaceId } from "@/server/v3/page-workspace";

describe("pageWorkspaceId", () => {
  it("falls back to the default workspace for a non-member", async () => {
    expect(await pageWorkspaceId()).toBe("1");
    expect(users.membership).toHaveBeenCalledWith(expect.anything(), 3);
  });
});
