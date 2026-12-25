import { describe, expect, it, vi } from "vitest";

const queries = vi.hoisted(() => ({
  upsertInsurancePolicy: vi.fn(() => 1),
  deleteInsurancePolicy: vi.fn(() => true),
  addInsuranceDocument: vi.fn(() => null),
  setInsuranceDocumentKind: vi.fn(),
  INSURANCE_MIME: ["image/png", "application/pdf"],
  MAX_INSURANCE_FILE: 1000,
}));
vi.mock("@/server/db/queries/insurance", () => queries);
vi.mock("@/server/lib/insurance-input", () => ({
  parsePolicyInput: vi.fn((body: { id?: number }) => ({ name: "Life", id: body?.id })),
  parseDocumentKind: vi.fn(() => null),
}));
vi.mock("@/server/lib/import/request", () => ({ readBoundedFormData: vi.fn() }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));

import { DELETE, PATCH } from "@/app/api/insurance/[id]/route";
import { POST as addDocument } from "@/app/api/insurance/[id]/documents/route";

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const jsonRequest = (method: string) =>
  new Request("http://test.local/api/insurance/x", {
    method,
    headers: { "content-type": "application/json" },
    body: method === "PATCH" ? "{}" : undefined,
  });

describe("insurance policy route id validation", () => {
  it("rejects malformed ids on policy PATCH/DELETE and document upload", async () => {
    for (const id of ["0", "-1", "abc", "1.5", "true"]) {
      expect((await PATCH(jsonRequest("PATCH"), context(id))).status).toBe(400);
      expect((await DELETE(jsonRequest("DELETE"), context(id))).status).toBe(400);
      expect(
        (
          await addDocument(
            new Request("http://test.local/api/insurance/x/documents", { method: "POST" }),
            context(id),
          )
        ).status,
      ).toBe(400);
    }
    expect(queries.upsertInsurancePolicy).not.toHaveBeenCalled();
    expect(queries.deleteInsurancePolicy).not.toHaveBeenCalled();
    expect(queries.addInsuranceDocument).not.toHaveBeenCalled();
  });

  it("uses the parsed policy id for valid requests", async () => {
    expect((await PATCH(jsonRequest("PATCH"), context("7"))).status).toBe(200);
    expect(queries.upsertInsurancePolicy).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ id: 7 }),
    );
    expect((await DELETE(jsonRequest("DELETE"), context("7"))).status).toBe(200);
    expect(queries.deleteInsurancePolicy).toHaveBeenCalledWith(1, 7);
  });
});
