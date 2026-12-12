import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Household } from "@/lib/household";
import { SYNC_ERRORS } from "@/lib/sync-errors";
import { createTestQueryClient, jsonResponse, stubFetch } from "./helpers";

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));

import { useHousehold } from "@/hooks/use-household";
import { usePlan } from "@/hooks/use-plan";
import { useSyncErrorText } from "@/hooks/use-sync-error-text";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>;
}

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

describe("P0 hooks", () => {
  beforeEach(() => {
    toastSuccess.mockClear();
    toastError.mockClear();
  });

  it("useHousehold loads, saves optimistically and reports failure", async () => {
    let putStatus = 200;
    const fetch = stubFetch((input, init) => {
      if (String(input) === "/api/settings" && init?.method === "PUT") {
        if (putStatus !== 200) return jsonResponse({ message: "nope" }, putStatus);
        return jsonResponse({ household: { ...household, gentleMode: true } });
      }
      return jsonResponse({ household });
    });

    const { result } = renderHook(() => useHousehold(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.household.gentleMode).toBe(false);

    act(() => result.current.save({ gentleMode: true }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    expect(toastSuccess).toHaveBeenCalledWith("common.saved");

    putStatus = 500;
    act(() => result.current.save({ gentleMode: false }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });

  it("usePlan loads, patches and exposes retry", async () => {
    const fetch = stubFetch((input, init) => {
      if (String(input) === "/api/plan" && init?.method === "PUT") {
        return jsonResponse({ plan: JSON.parse(String(init.body)).plan });
      }
      return jsonResponse({ plan: { homeStyle: "cards" } });
    });

    const { result } = renderHook(() => usePlan(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      await result.current.update({ homeStyle: "table" } as never);
    });
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/plan", expect.objectContaining({ method: "PUT" })),
    );
    expect(result.current.retry).toBeTypeOf("function");
  });

  it("useHousehold rolls back nothing when the save starts before settings load", async () => {
    let resolveGet: (value: Response) => void = () => {};
    const pendingGet = new Promise<Response>((resolve) => {
      resolveGet = resolve;
    });
    stubFetch((input, init) => {
      if (init?.method === "PUT") return jsonResponse({ message: "no" }, 400);
      return pendingGet;
    });

    const { result } = renderHook(() => useHousehold(), { wrapper });
    act(() => result.current.save({ gentleMode: true }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    await act(async () => resolveGet(jsonResponse({ household })));
  });

  it("usePlan saves before the plan loads by reading the stored plan first", async () => {
    let resolveGet: (value: Response) => void = () => {};
    const pendingGet = new Promise<Response>((resolve) => {
      resolveGet = resolve;
    });
    let gets = 0;
    const fetch = stubFetch((input, init) => {
      if (init?.method === "PUT") {
        return jsonResponse({ plan: JSON.parse(String(init.body)).plan });
      }
      gets++;
      if (gets === 1) return pendingGet;
      return jsonResponse({ plan: { homeStyle: "cards", currency: "ILS" } });
    });

    const { result } = renderHook(() => usePlan(), { wrapper });
    const saving = act(async () => {
      const update = result.current.update({ homeStyle: "table" } as never);
      resolveGet(jsonResponse({ plan: { homeStyle: "cards" } }));
      await update;
    });
    await saving;
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/plan", expect.objectContaining({ method: "PUT" })),
    );
  });

  it("usePlan restores the previous plan when a save fails after loading", async () => {
    stubFetch((input, init) => {
      if (String(input) === "/api/plan" && init?.method === "PUT")
        return jsonResponse({ message: "no" }, 500);
      return jsonResponse({ plan: { homeStyle: "cards" } });
    });

    const { result } = renderHook(() => usePlan(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await expect(result.current.update({ homeStyle: "table" } as never)).rejects.toBeTruthy();
    expect(result.current.plan.homeStyle).toBe("cards");
  });

  it("useSyncErrorText translates mapped errors and keeps raw English detail", () => {
    const { result } = renderHook(() => useSyncErrorText(), { wrapper });
    expect(result.current(`${SYNC_ERRORS.invalidPassword} (Timeout)`)).toEqual({
      message: "syncErrors.invalidPassword",
      detail: "Timeout",
    });
    expect(result.current("some odd bank text")).toEqual({
      message: "syncErrors.unknown",
      detail: "some odd bank text",
    });
    expect(result.current("שגיאה מהבנק")).toEqual({ message: "שגיאה מהבנק", detail: null });
  });

  it("useUndoableDelete deletes, refreshes and restores from the toast action", async () => {
    const fetch = stubFetch((input, init) => {
      if (init?.method === "DELETE") return jsonResponse({ success: true });
      return jsonResponse({ success: true });
    });
    const { result } = renderHook(
      () =>
        useUndoableDelete<{ id: number; name: string }>(
          "goal",
          "plan",
          (item) => item.id,
          (item) => item.name,
        ),
      { wrapper },
    );

    act(() => result.current.mutate({ id: 7, name: "Trip" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(String(fetch.mock.calls[0][0])).toContain("/api/plan?kind=goal&id=7");

    const options = toastSuccess.mock.calls[0][1] as {
      action: { onClick: () => void };
    };
    act(() => options.action.onClick());
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/plan",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ kind: "goal", item: { name: "Trip" } }),
        }),
      ),
    );
  });

  it("useUndoableDelete reports a delete failure", async () => {
    stubFetch(() => jsonResponse({ message: "no" }, 500));
    const { result } = renderHook(
      () =>
        useUndoableDelete<{ id: number; name: string }>(
          "goal",
          "plan",
          (i) => i.id,
          (i) => i.name,
        ),
      { wrapper },
    );
    act(() => result.current.mutate({ id: 8, name: "No" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("investments.deleteFailed"));
  });
});
