import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deliverOtp: vi.fn(() => ({ ok: true })),
  getAccount: vi.fn(() => ({ ownershipSharePct: 50, origin: "self" })),
  updateAccountOwnership: vi.fn(),
  getPensionCredentials: vi.fn(() => null),
}));

vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: vi.fn(() => 1),
}));
vi.mock("@/server/sync/otp-bridge", () => ({
  deliverOtp: mocks.deliverOtp,
  listPendingOtps: vi.fn(() => []),
}));
vi.mock("@/server/db/queries/accounts", () => ({
  getAccount: mocks.getAccount,
  updateAccountOwnership: mocks.updateAccountOwnership,
}));
vi.mock("@/server/pension/sync", () => ({
  deletePensionConnection: vi.fn(),
  getPensionCredentials: mocks.getPensionCredentials,
  listPensionConnections: vi.fn(() => []),
  savePensionConnection: vi.fn(() => ({ id: 1 })),
  startPensionSync: vi.fn(),
  otpKey: vi.fn(() => "otp-key"),
}));
vi.mock("@/server/demo/guard", () => ({
  demoBlockedResponse: vi.fn(() => null),
  demoWorkspaceBlockedResponse: vi.fn(() => null),
}));

import { PATCH as accountPatch } from "@/app/api/accounts/[id]/route";
import { GET as pensionGet } from "@/app/api/pension/route";
import { POST as otpPost } from "@/app/api/sync/otp/route";

const post = (body: unknown) =>
  new Request("http://test.local/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("API strict validation round three", () => {
  it("rejects boolean syncRunId without delivering an OTP", async () => {
    expect((await otpPost(post({ syncRunId: true, code: "1234" }))).status).toBe(400);
    expect((await otpPost(post({ syncRunId: " ", code: "1234" }))).status).toBe(400);
    expect(mocks.deliverOtp).not.toHaveBeenCalled();
  });

  it("rejects boolean ownership share on account PATCH", async () => {
    const res = await accountPatch(
      new Request("http://test.local/api/accounts/1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ownershipSharePct: true }),
      }),
      { params: Promise.resolve({ id: "1" }) },
    );
    expect(res.status).toBe(400);
    expect(mocks.updateAccountOwnership).not.toHaveBeenCalled();
  });

  it("rejects a non-numeric pension connection id before querying", async () => {
    const res = await pensionGet(new Request("http://test.local/api/pension?credentialsId=true"));
    expect(res.status).toBe(400);
    expect(mocks.getPensionCredentials).not.toHaveBeenCalled();
  });
});
