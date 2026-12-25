import { describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => vi.fn(() => ({ transactions: [], total: 0 })));

vi.mock("@/server/db/queries/transactions", () => ({ queryTransactions: query }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));
vi.mock("@/server/lib/account-privacy", () => ({ viewerHiddenRows: () => [] }));
vi.mock("@/server/lib/account-owners", () => ({ ownerScopeFromParam: () => undefined }));

import { GET } from "@/app/api/transactions/route";

describe("legacy transactions query validation", () => {
  it("rejects impossible calendar dates", async () => {
    for (const queryString of ["from=2026-02-30", "to=2026-13-01", "from=2026-04-31"]) {
      const response = await GET(new Request(`http://test.local/api/transactions?${queryString}`));
      expect(response.status).toBe(400);
    }
    expect(query).not.toHaveBeenCalled();
  });

  it("keeps only positive integer ids in repeatable filters", async () => {
    const response = await GET(
      new Request(
        "http://test.local/api/transactions?from=2026-02-01&to=2026-02-28&categoryIds=2&categoryIds=1.5&categoryIds=true&credentialIds=3&credentialIds=false",
      ),
    );
    expect(response.status).toBe(200);
    expect(query).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        from: "2026-02-01",
        to: "2026-02-28",
        categoryIds: [2],
        credentialIds: [3],
      }),
    );
  });
});
