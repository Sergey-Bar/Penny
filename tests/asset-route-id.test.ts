import { describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  updateAsset: vi.fn(() => true),
  deleteAsset: vi.fn(() => true),
}));
vi.mock("@/server/db/queries/assets", () => repo);
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));

import { DELETE, PUT } from "@/app/api/assets/[id]/route";

const context = (id: string) => ({ params: Promise.resolve({ id }) });

describe("asset route id validation", () => {
  it("rejects zero, negative, fractional and non-numeric ids", async () => {
    for (const id of ["0", "-1", "abc", "1.5", "true"]) {
      const put = await PUT(
        new Request("http://test.local/api/assets/x", { method: "PUT", body: "{}" }),
        context(id),
      );
      expect(put.status).toBe(400);
      const del = await DELETE(
        new Request("http://test.local/api/assets/x", { method: "DELETE" }),
        context(id),
      );
      expect(del.status).toBe(400);
    }
    expect(repo.updateAsset).not.toHaveBeenCalled();
    expect(repo.deleteAsset).not.toHaveBeenCalled();
  });
});
