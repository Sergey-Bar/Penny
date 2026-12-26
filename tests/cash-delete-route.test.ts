import { describe, expect, it, vi } from "vitest";

const del = vi.hoisted(() => vi.fn(() => true));

vi.mock("@/server/db/queries/transactions", () => ({
  deleteCashExpense: del,
  getWalletRows: vi.fn(),
  insertCashExpense: vi.fn(),
}));
vi.mock("@/server/db/queries/settings", () => ({ getAppSettings: vi.fn() }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));

import { DELETE } from "@/app/api/transactions/cash/route";

describe("cash expense delete id validation", () => {
  it("rejects missing and malformed ids without deleting", async () => {
    for (const query of ["", "?id=", "?id=abc", "?id=1.5", "?id=0", "?id=-2", "?id=true"]) {
      const response = await DELETE(new Request(`http://test.local/api/transactions/cash${query}`));
      expect(response.status, query).toBe(400);
    }
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes a positive integer id and reports a missing row", async () => {
    const ok = await DELETE(new Request("http://test.local/api/transactions/cash?id=7"));
    expect(ok.status).toBe(200);
    expect(del).toHaveBeenCalledWith(1, 7);
    del.mockReturnValueOnce(false);
    const missing = await DELETE(new Request("http://test.local/api/transactions/cash?id=8"));
    expect(missing.status).toBe(404);
  });
});
