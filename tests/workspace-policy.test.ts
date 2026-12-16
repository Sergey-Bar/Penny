import { describe, expect, it } from "vitest";
import { chooseWorkspaceId } from "@penny/db";

const base = {
  cookie: 0,
  env: 1,
  defaultWorkspace: 1,
  hasUser: true,
  isAdmin: false,
  isMember: () => false,
};

describe("chooseWorkspaceId", () => {
  it("keeps the configured workspace when access is disabled", () => {
    expect(
      chooseWorkspaceId({ ...base, cookie: 0, env: 7, defaultWorkspace: null, hasUser: false }),
    ).toBe(7);
    expect(
      chooseWorkspaceId({ ...base, cookie: 5, env: 7, defaultWorkspace: null, hasUser: false }),
    ).toBe(5);
  });

  it("lets an admin or member use the requested workspace", () => {
    expect(chooseWorkspaceId({ ...base, cookie: 2, isAdmin: true })).toBe(2);
    expect(chooseWorkspaceId({ ...base, cookie: 3, isMember: (ws) => ws === 3 })).toBe(3);
  });

  it("falls back to the default workspace for a non-member or an invalid cookie", () => {
    expect(chooseWorkspaceId({ ...base, cookie: 3, defaultWorkspace: 1 })).toBe(1);
    expect(chooseWorkspaceId({ ...base, cookie: -1, defaultWorkspace: 4 })).toBe(4);
    expect(chooseWorkspaceId({ ...base, cookie: 0, defaultWorkspace: null, env: 6 })).toBe(6);
  });
});
