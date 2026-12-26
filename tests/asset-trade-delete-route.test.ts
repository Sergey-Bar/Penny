import { describe, expect, it, vi } from "vitest";

const del = vi.hoisted(() => vi.fn(() => true));
vi.mock("@/server/db/queries/holding-trades", () => ({ deleteTrade: del }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));

import { DELETE } from "@/app/api/assets/trades/[tradeId]/route";

const context = (tradeId: string) => ({ params: Promise.resolve({ tradeId }) });

describe("asset trade delete id validation", () => {
  it("rejects malformed trade ids without deleting", async () => {
    for (const tradeId of ["0", "-1", "abc", "1.5", "true"]) {
      const response = await DELETE(
        new Request("http://test.local/api/assets/trades/x", { method: "DELETE" }),
        context(tradeId),
      );
      expect(response.status).toBe(400);
    }
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes a positive integer trade id", async () => {
    const response = await DELETE(
      new Request("http://test.local/api/assets/trades/7", { method: "DELETE" }),
      context("7"),
    );
    expect(response.status).toBe(200);
    expect(del).toHaveBeenCalledWith(1, 7);
    del.mockReturnValueOnce(false);
    const missing = await DELETE(
      new Request("http://test.local/api/assets/trades/8", { method: "DELETE" }),
      context("8"),
    );
    expect(missing.status).toBe(404);
  });
});
