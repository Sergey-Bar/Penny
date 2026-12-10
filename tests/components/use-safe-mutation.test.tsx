import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSafeMutation } from "@/hooks/use-safe-mutation";
const makeClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false },
    },
  });

describe("useSafeMutation", () => {
  it("returns the cache to the last confirmed value when the write fails", async () => {
    const client = makeClient();
    client.setQueryData(["account"], { balance: 100 });
    const mutationFn = vi.fn().mockRejectedValue(new Error("server said no"));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () =>
        useSafeMutation({
          mutationFn,
          queryKey: ["account"],
          optimistic: () => ({ balance: 90 }),
        }),
      { wrapper },
    );

    act(() => result.current.mutate(undefined));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(["account"])).toEqual({ balance: 100 });
  });

  it("keeps the optimistic value when the write succeeds", async () => {
    const client = makeClient();
    client.setQueryData(["account"], { balance: 100 });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () =>
        useSafeMutation({
          mutationFn: async () => ({ ok: true }),
          queryKey: ["account"],
          optimistic: () => ({ balance: 90 }),
        }),
      { wrapper },
    );

    act(() => result.current.mutate(undefined));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(["account"])).toEqual({ balance: 90 });
  });
});
