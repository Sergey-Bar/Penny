import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ startSync: vi.fn(), submitSyncOtp: vi.fn() }));
const sonner = vi.hoisted(() => ({ warning: vi.fn(), error: vi.fn(), success: vi.fn() }));
vi.mock("@/lib/api", () => ({ startSync: api.startSync, submitSyncOtp: api.submitSyncOtp }));
vi.mock("sonner", () => ({ toast: sonner }));

import { SyncButton } from "@/components/dashboard/sync-button";
import { renderWithQuery } from "./helpers";

describe("SyncButton", () => {
  it("shows the provider warning from provider-done as a toast", async () => {
    let onEvent: ((event: { type: string; data: Record<string, unknown> }) => void) | undefined;
    api.startSync.mockImplementation((_id, callback) => {
      onEvent = callback;
      return { cancel: vi.fn() };
    });
    const user = userEvent.setup();
    renderWithQuery(<SyncButton onComplete={() => {}} />);

    await user.click(screen.getByRole("button", { name: "dashboard.syncAndCategorize" }));
    onEvent?.({
      type: "provider-done",
      data: {
        provider: "moneytor",
        ok: true,
        added: 2,
        updated: 0,
        warning: "Moneytor history was truncated at the page limit; run the sync again later.",
      },
    });

    expect(sonner.warning).toHaveBeenCalledWith(
      "dashboard.providerWarning",
      expect.objectContaining({
        description: "Moneytor history was truncated at the page limit; run the sync again later.",
      }),
    );
  });
});
