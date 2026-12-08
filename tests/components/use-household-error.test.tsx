import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Household } from "@/lib/household";
import { createTestQueryClient } from "./helpers";

const { getSettings, updateSettings, toastError } = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ getSettings, updateSettings }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

import { useHousehold } from "@/hooks/use-household";

const household: Household = {
  members: [],
  incomeShape: null,
  moneyStyle: null,
  relationshipStatus: null,
  structure: null,
  aliyahDate: null,
  gentleMode: false,
  gentleSuggestionDismissed: false,
  welcomeDismissed: true,
  events: [],
};

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>;
}

describe("useHousehold error copy", () => {
  it("uses the generic retry copy when the rejection is not an Error", async () => {
    getSettings.mockResolvedValue({ household });
    updateSettings.mockRejectedValue("plain failure");

    const { result } = renderHook(() => useHousehold(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.save({ gentleMode: true }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("common.tryAgain"));
  });
});
