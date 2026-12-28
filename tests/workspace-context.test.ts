import { describe, expect, it } from "vitest";

const request = (workspaceId?: string) =>
  new Request("http://127.0.0.1/api/test", {
    headers: workspaceId == null ? {} : { "x-workspace-id": workspaceId },
  });

describe("getWorkspaceIdFromRequest", () => {
  it("uses the proxy-selected workspace and falls back to the configured one when absent", async () => {
    const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
    expect(getWorkspaceIdFromRequest(request("7"))).toBe(7);
    expect(getWorkspaceIdFromRequest(request())).toBe(Number(process.env.PENNY_WORKSPACE_ID ?? 1));
  });

  it("rejects an invalid explicit workspace id", async () => {
    const { getWorkspaceIdFromRequest } = await import("@/server/lib/workspace-context");
    expect(() => getWorkspaceIdFromRequest(request("nope"))).toThrow(/Workspace access denied/);
    expect(() => getWorkspaceIdFromRequest(request("0"))).toThrow(/Workspace access denied/);
    expect(() => getWorkspaceIdFromRequest(request("-2"))).toThrow(/Workspace access denied/);
  });
});
