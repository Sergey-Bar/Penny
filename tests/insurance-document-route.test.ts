import { describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  getInsuranceDocument: vi.fn(() => null),
  deleteInsuranceDocument: vi.fn(() => true),
  insuranceDocumentFile: vi.fn(() => null),
  setInsuranceDocumentClaimStatus: vi.fn(() => true),
  setInsuranceDocumentKind: vi.fn(() => true),
  FILE_MIME: { "image/png": "image/png" },
}));

vi.mock("@/server/db/queries/insurance", () => repo);
vi.mock("@/server/lib/insurance-input", () => ({
  parseDocumentKind: (v: unknown) =>
    v === "policy" || v === "appendix" || v === "renewal" || v === "claim" || v === "other"
      ? v
      : null,
  parseClaimStatus: (v: unknown) =>
    v === "open" || v === "submitted" || v === "approved" || v === "paid" || v === "rejected"
      ? v
      : null,
}));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));

import { DELETE, GET, PATCH } from "@/app/api/insurance/documents/[docId]/route";

const context = (docId: string) => ({ params: Promise.resolve({ docId }) });
const patchRequest = () =>
  new Request("http://test.local/api/insurance/documents/x", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "other" }),
  });

describe("insurance document id validation", () => {
  it("rejects malformed doc ids on GET, PATCH and DELETE", async () => {
    for (const docId of ["0", "-1", "abc", "1.5", "true"]) {
      expect((await GET(new Request("http://test.local/x"), context(docId))).status).toBe(400);
      expect((await PATCH(patchRequest(), context(docId))).status).toBe(400);
      expect(
        (await DELETE(new Request("http://test.local/x", { method: "DELETE" }), context(docId)))
          .status,
      ).toBe(400);
    }
    expect(repo.getInsuranceDocument).not.toHaveBeenCalled();
    expect(repo.setInsuranceDocumentKind).not.toHaveBeenCalled();
    expect(repo.deleteInsuranceDocument).not.toHaveBeenCalled();
  });

  it("uses a valid id for document operations", async () => {
    expect((await GET(new Request("http://test.local/x"), context("7"))).status).toBe(404);
    expect(repo.getInsuranceDocument).toHaveBeenCalledWith(1, 7);
    expect((await PATCH(patchRequest(), context("7"))).status).toBe(200);
    expect(repo.setInsuranceDocumentKind).toHaveBeenCalledWith(1, 7, "other");
    expect(
      (await DELETE(new Request("http://test.local/x", { method: "DELETE" }), context("7"))).status,
    ).toBe(200);
    expect(repo.deleteInsuranceDocument).toHaveBeenCalledWith(1, 7);
  });
});
