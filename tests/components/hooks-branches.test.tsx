import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sonner = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("sonner", () => ({
  toast: { success: sonner.toastSuccess, error: sonner.toastError },
}));

import { useHousehold } from "@/hooks/use-household";
import { usePlan } from "@/hooks/use-plan";
import { useSyncErrorText } from "@/hooks/use-sync-error-text";
import { EMPTY_HOUSEHOLD } from "@/lib/household";
import { SYNC_ERRORS } from "@/lib/sync-errors";
import { createTestQueryClient, jsonResponse, stubFetch } from "./helpers";

function wrapper({ children }: { children: ReactNode }) {
  const client = createTestQueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  sonner.toastSuccess.mockClear();
  sonner.toastError.mockClear();
});

describe("useSyncErrorText remaining branches", () => {
  it("maps a known error without a detail to a null detail", () => {
    const { result } = renderHook(() => useSyncErrorText());
    expect(result.current(SYNC_ERRORS.network)).toEqual({
      message: "syncErrors.network",
      detail: null,
    });
  });

  it("keeps an unknown Hebrew message, and returns a null detail for an empty one", () => {
    const { result } = renderHook(() => useSyncErrorText());
    expect(result.current("שגיאה לא ממופה")).toEqual({
      message: "שגיאה לא ממופה",
      detail: null,
    });
    expect(result.current("")).toEqual({ message: "syncErrors.unknown", detail: null });
  });
});

describe("useHousehold remaining branches", () => {
  it("saves onto EMPTY_HOUSEHOLD when the initial load failed and calls the caller's onSuccess", async () => {
    stubFetch((input, init) => {
      if (init?.method === "PUT")
        return jsonResponse({ household: { ...EMPTY_HOUSEHOLD, gentleMode: true } });
      return jsonResponse({ error: "down" }, 500);
    });
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useHousehold(), { wrapper });
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.household).toEqual(EMPTY_HOUSEHOLD);

    await act(async () => {
      result.current.save({ gentleMode: true }, { onSuccess });
    });

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(sonner.toastSuccess).toHaveBeenCalledWith("common.saved");
  });

  it("uses the generic retry line for a non-Error rejection", async () => {
    const mock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") return Promise.reject("offline");
      return Promise.resolve(jsonResponse({ household: EMPTY_HOUSEHOLD }));
    });
    vi.stubGlobal("fetch", mock);

    const { result } = renderHook(() => useHousehold(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      result.current.save({ gentleMode: true });
    });
    await waitFor(() => expect(sonner.toastError).toHaveBeenCalled());
  });
});

describe("useHousehold failed save without a snapshot", () => {
  it("rolls nothing back when the load failed and the save also fails", async () => {
    stubFetch((input, init) =>
      init?.method === "PUT"
        ? jsonResponse({ error: "no" }, 500)
        : jsonResponse({ error: "down" }, 500),
    );
    const { result } = renderHook(() => useHousehold(), { wrapper });
    await waitFor(() => expect(result.current.failed).toBe(true));
    await act(async () => {
      result.current.save({ gentleMode: true });
    });
    await waitFor(() => expect(sonner.toastError).toHaveBeenCalled());
    expect(result.current.household).toEqual(EMPTY_HOUSEHOLD);
  });
});

describe("usePlan remaining branches", () => {
  it("merges a patch onto the stored plan when saving before the first load settles", async () => {
    const stored = { monthStartDay: 10, homeStyle: "classic", retirementAge: 60 };
    const fetch = stubFetch((input, init) => {
      if (init?.method === "PUT") return jsonResponse({ plan: { ...stored, simpleMode: true } });
      return new Promise((resolve) =>
        setTimeout(() => resolve(jsonResponse({ plan: stored })), 25),
      );
    });

    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.update({ simpleMode: true });
    });

    const put = fetch.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      plan: expect.objectContaining({ monthStartDay: 10, homeStyle: "classic", simpleMode: true }),
    });
  });

  it("retries a failed load", async () => {
    let calls = 0;
    stubFetch(() => {
      calls += 1;
      return calls === 1
        ? jsonResponse({ error: "down" }, 500)
        : jsonResponse({ plan: { monthStartDay: 9 } });
    });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await waitFor(() => expect(result.current.failed).toBe(true));
    await act(async () => {
      await result.current.retry();
    });
    await waitFor(() => expect(result.current.plan.monthStartDay).toBe(9));
  });

  it("swallows a failed save when there is no optimistic snapshot", async () => {
    const fetch = stubFetch((input, init) => {
      if (init?.method === "PUT") return jsonResponse({ error: "no" }, 500);
      return new Promise((resolve) => setTimeout(() => resolve(jsonResponse({ plan: {} })), 25));
    });
    const { result } = renderHook(() => usePlan(), { wrapper });
    await act(async () => {
      await result.current.update({ simpleMode: true }).catch(() => undefined);
    });
    expect(fetch.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(true);
  });
});
