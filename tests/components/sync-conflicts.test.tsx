import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncConflictDto } from "@penny/contracts";
import { SyncConflicts } from "@/components/v3/sync-conflicts";
import { expectNoSeriousA11yViolations } from "./helpers";

const fetchJSON = vi.fn();

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `v3Sync.${key}.${JSON.stringify(values)}` : `v3Sync.${key}`,
  useLocale: () => "en",
}));

vi.mock("@/lib/api/core", () => ({
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      readonly status = 500,
      readonly code = "error",
    ) {
      super(message);
    }
  },
  fetchJSON: (...args: unknown[]) => fetchJSON(...args),
  jsonInit: (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }),
}));

const conflict: SyncConflictDto = {
  id: "11111111-1111-4111-8111-111111111111",
  deviceId: "22222222-2222-4222-8222-222222222222",
  entityType: "transactions",
  entityId: "42",
  baseVersion: 0,
  serverVersion: 1,
  op: "upsert",
  payload: { amount: "99.00", description: "Coffee" },
  reason: "money_version_changed",
  status: "open",
  createdAt: "2026-12-15T10:00:00.000Z",
  resolvedAt: null,
};

describe("SyncConflicts", () => {
  beforeEach(() => {
    fetchJSON.mockReset();
  });

  it("shows the local payload and accepts it after an explicit confirmation", async () => {
    fetchJSON
      .mockResolvedValueOnce({ conflictId: conflict.id, status: "resolved", version: 2, seq: "9" })
      .mockResolvedValueOnce({ conflicts: [] });
    const { container } = render(<SyncConflicts initial={[conflict]} workspaceId="1" />);

    expect(screen.getByText("99.00")).toBeInTheDocument();
    expect(screen.getByText("Coffee")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "v3Sync.keepLocal" }));
    expect(screen.getByText("v3Sync.confirmLocal")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "v3Sync.confirm" }));
    await waitFor(() =>
      expect(fetchJSON).toHaveBeenNthCalledWith(
        1,
        `/api/v3/sync/conflicts/${conflict.id}/resolve`,
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ resolution: "accept_local" }),
        }),
      ),
    );
    expect(await screen.findByText("v3Sync.empty")).toBeInTheDocument();
    await expectNoSeriousA11yViolations(container);
  });

  it("keeps the server value and handles a conflict that moved again", async () => {
    const { ApiError } = await import("@/lib/api/core");
    fetchJSON
      .mockRejectedValueOnce(new ApiError("moved", 409, "conflict_moved"))
      .mockResolvedValueOnce({ conflicts: [conflict] });
    render(<SyncConflicts initial={[conflict]} workspaceId="1" />);

    fireEvent.click(screen.getByRole("button", { name: "v3Sync.keepServer" }));
    fireEvent.click(screen.getByRole("button", { name: "v3Sync.confirm" }));

    await waitFor(() => expect(screen.getByText("v3Sync.moved")).toBeInTheDocument());
    expect(fetchJSON).toHaveBeenNthCalledWith(2, "/api/v3/sync/conflicts", {
      headers: { "x-workspace-id": "1" },
    });
  });

  it("renders the empty state without any actions", () => {
    render(<SyncConflicts initial={[]} workspaceId="1" />);
    expect(screen.getByText("v3Sync.empty")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
