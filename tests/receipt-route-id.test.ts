import { describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  getReceipt: vi.fn(),
  deleteReceipt: vi.fn(() => true),
  receiptFile: vi.fn(() => null),
}));

vi.mock("@/server/db/queries/receipts", () => repo);
vi.mock("@/server/db/queries/insurance", () => ({ FILE_MIME: { "image/png": "image/png" } }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));

import { DELETE, GET } from "@/app/api/receipts/[id]/route";

const context = (id: string) => ({ params: Promise.resolve({ id }) });

describe("receipt route id validation", () => {
  it("rejects malformed ids on GET and DELETE", async () => {
    for (const id of ["0", "-2", "abc", "1.5", "true"]) {
      const getResponse = await GET(new Request("http://test.local/api/receipts/x"), context(id));
      expect(getResponse.status).toBe(400);
      const deleteResponse = await DELETE(
        new Request("http://test.local/api/receipts/x", { method: "DELETE" }),
        context(id),
      );
      expect(deleteResponse.status).toBe(400);
    }
    expect(repo.getReceipt).not.toHaveBeenCalled();
    expect(repo.deleteReceipt).not.toHaveBeenCalled();
  });

  it("uses the parsed id for valid requests", async () => {
    repo.getReceipt.mockReturnValueOnce(null);
    const missing = await GET(new Request("http://test.local/api/receipts/7"), context("7"));
    expect(missing.status).toBe(404);
    expect(repo.getReceipt).toHaveBeenCalledWith(1, 7);

    const deleted = await DELETE(
      new Request("http://test.local/api/receipts/7", { method: "DELETE" }),
      context("7"),
    );
    expect(deleted.status).toBe(200);
    expect(repo.deleteReceipt).toHaveBeenCalledWith(1, 7);
  });
});
