import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db/queries/budgets", () => ({
  getBudgetMoves: vi.fn(() => ({})),
  setBudgetMoves: vi.fn(),
}));
vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: vi.fn(() => 1),
}));

import { DELETE, GET, POST } from "@/app/api/budgets/moves/route";

describe("budget moves route month validation", () => {
  it("rejects impossible months on GET, POST and DELETE", async () => {
    const get = await GET(new Request("http://test.local/api/budgets/moves?month=2026-13"));
    expect(get.status).toBe(400);

    const post = await POST(
      new Request("http://test.local/api/budgets/moves", {
        method: "POST",
        body: JSON.stringify({ month: "2026-13", from: 1, to: 2, amount: 50 }),
      }),
    );
    expect(post.status).toBe(400);

    const del = await DELETE(new Request("http://test.local/api/budgets/moves?month=2026-99"));
    expect(del.status).toBe(400);
  });

  it("rejects non-decimal or fractional move indexes", async () => {
    for (const index of ["0x1", "1e1", "1.5", "", "abc"]) {
      const response = await DELETE(
        new Request(`http://test.local/api/budgets/moves?month=2026-11&index=${index}`),
      );
      expect(response.status, index).toBe(400);
    }
  });
});
