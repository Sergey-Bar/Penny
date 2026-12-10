import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  enabled: true,
  user: null as { id: number; isAdmin: boolean } | null,
  member: "dana" as string | null,
}));

vi.mock("@/server/lib/user-access", () => ({
  accessEnabled: () => state.enabled,
  currentUser: () => state.user,
}));
vi.mock("@/server/db/queries/account-shares", () => ({
  memberIdForUser: () => state.member,
  accountPrivacy: () => ({ hidden: ["111"], totalsOnly: ["222"] }),
}));
vi.mock("server-only", () => ({}));

import { viewerExcludedAccounts, viewerHiddenRows } from "@/server/lib/account-privacy";

const request = new Request("http://localhost/api/test");

describe("account privacy request gate", () => {
  it("hides nothing when access control is off", () => {
    state.enabled = false;
    expect(viewerExcludedAccounts(request, 1)).toEqual({ hidden: [], totalsOnly: [] });
  });

  it("hides nothing for an unknown user or the owner", () => {
    state.enabled = true;
    state.user = null;
    expect(viewerExcludedAccounts(request, 1)).toEqual({ hidden: [], totalsOnly: [] });
    state.user = { id: 1, isAdmin: true };
    expect(viewerExcludedAccounts(request, 1)).toEqual({ hidden: [], totalsOnly: [] });
  });

  it("returns the linked member's hidden and totals-only accounts, and both kinds as rows", () => {
    state.user = { id: 2, isAdmin: false };
    expect(viewerExcludedAccounts(request, 1)).toEqual({ hidden: ["111"], totalsOnly: ["222"] });
    expect(viewerHiddenRows(request, 1)).toEqual(["111", "222"]);
  });
});
