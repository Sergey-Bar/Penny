import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getInboxDetail: vi.fn(),
  markInboxApplied: vi.fn(),
  readInboxFile: vi.fn(),
  reopenInbox: vi.fn(),
  upsertInsurancePolicy: vi.fn(),
  addInsuranceDocument: vi.fn(),
}));

vi.mock("@/server/documents/repository", () => ({
  getInboxDetail: mocks.getInboxDetail,
  markInboxApplied: mocks.markInboxApplied,
  readInboxFile: mocks.readInboxFile,
  reopenInbox: mocks.reopenInbox,
}));
vi.mock("@/server/db/queries/insurance", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db/queries/insurance")>()),
  upsertInsurancePolicy: mocks.upsertInsurancePolicy,
  addInsuranceDocument: mocks.addInsuranceDocument,
}));

import { approveInbox } from "@/server/documents/apply";

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe("document apply policy failure", () => {
  it("reports a policy that could not be saved", () => {
    mocks.getInboxDetail.mockReturnValue({
      id: 1,
      fileName: "policy.pdf",
      originalName: "policy.pdf",
      mime: "application/pdf",
      size: 1,
      kind: "insurance_policy",
      status: "needs_review",
      confidence: 0.9,
      error: null,
      createdAt: "2026-12-01",
      extraction: {
        kind: "insurance_policy",
        confidence: 0.9,
        evidence: [],
        fields: {},
        warnings: [],
        needsConsent: false,
        usedAI: false,
        manual: false,
        insurancePolicy: { name: "Life", monthlyPremium: 80 },
      },
      result: null,
    });
    mocks.upsertInsurancePolicy.mockReturnValue(null);

    expect(() => approveInbox(1, 1)).toThrow("could not save the policy");
    expect(mocks.markInboxApplied).not.toHaveBeenCalled();
  });
});
