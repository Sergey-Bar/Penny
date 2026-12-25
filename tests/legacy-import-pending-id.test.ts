import { describe, expect, it, vi } from "vitest";

const imports = vi.hoisted(() => ({ getPendingFile: vi.fn(() => null) }));
vi.mock("@/server/lib/workspace-context", () => ({ getWorkspaceIdFromRequest: () => 1 }));
vi.mock("@/server/db/queries/imports", () => imports);
vi.mock("@/server/lib/import/pending", () => ({
  finishPending: vi.fn(),
  ignorePending: vi.fn(),
  parsePending: vi.fn(),
  retryPending: vi.fn(),
}));
vi.mock("@/server/lib/import/request", () => ({
  requireImportEditor: vi.fn(),
  readBody: vi.fn(async () => ({ action: "ignore" })),
}));

import { POST } from "@/app/api/import/pending/[id]/route";

const context = (id: string) => ({ params: Promise.resolve({ id }) });

describe("legacy pending import id validation", () => {
  it("rejects non-decimal and non-positive ids before lookup", async () => {
    for (const id of ["0x5", "1e3", "01", "0", "-2", "1.5", "abc"]) {
      const response = await POST(
        new Request("http://test.local/api/import/pending/x", { method: "POST" }),
        context(id),
      );
      expect(response.status).toBe(400);
    }
    expect(imports.getPendingFile).not.toHaveBeenCalled();
  });
});
