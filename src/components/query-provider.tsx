"use client";

import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // A failed query must say so: without this, every card that renders only its "empty"
        // state makes a network or server error look like the user has no data.
        queryCache: new QueryCache({
          onError: (error, query) => {
            // A card that renders its own error state and retry sets meta.silentError, so the
            // page does not show the same failure twice (a toast over the card).
            if ((query.meta as { silentError?: boolean } | undefined)?.silentError) return;
            const message =
              error instanceof Error && error.message.trim()
                ? error.message
                : "Could not load data.";
            toast.error(message);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // A 4xx answer will not change on retry (a bad id, a locked app, a missing
            // record), so only a dropped connection or a server fault is worth repeating.
            retry: (failureCount, error) => {
              const status = error instanceof ApiError ? error.status : undefined;
              if (status !== undefined && status !== "network" && status < 500) return false;
              return failureCount < 2;
            },
          },
        },
      }),
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
