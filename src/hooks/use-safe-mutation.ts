"use client";

import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * A mutation that may paint an optimistic value, but always returns the cache to the last
 * confirmed state when the server says no. A failed write never leaves the UI showing a change
 * that was not saved.
 */
export function useSafeMutation<TData, TError, TVariables, TContext = unknown>(options: {
  mutationFn: (variables: TVariables) => Promise<TData>;
  queryKey: QueryKey;
  /** Return the next cache value, or undefined to skip the optimistic paint. */
  optimistic?: (previous: unknown, variables: TVariables) => unknown;
  onSuccess?: (data: TData, variables: TVariables) => void;
  onError?: (error: TError, variables: TVariables) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation<TData, TError, TVariables, { previous: unknown }>({
    mutationFn: options.mutationFn,
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: options.queryKey });
      const previous = queryClient.getQueryData(options.queryKey);
      const next = options.optimistic?.(previous, variables);
      if (next !== undefined) queryClient.setQueryData(options.queryKey, next);
      return { previous };
    },
    onError: (error, variables, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(options.queryKey, context.previous);
      }
      options.onError?.(error, variables);
    },
    onSuccess: options.onSuccess,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: options.queryKey });
    },
  });
}
