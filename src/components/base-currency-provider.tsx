"use client";

import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import { getCurrencies } from "@/lib/api";
import { resetDisplayBase, setDisplayBase } from "@/lib/money";

/**
 * Loads the selected base currency once and keeps `shekels()` in sync. Amounts stay normalized to
 * ILS; only the display is converted, so every screen and report uses the same factor. A base with
 * no rate falls back to ILS instead of showing zero.
 */
export function BaseCurrencyProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ["base-currency"],
    queryFn: getCurrencies,
    staleTime: 5 * 60_000,
  });
  useEffect(() => {
    if (!query.data) return;
    setDisplayBase({
      code: query.data.base,
      rate: query.data.baseRate ?? 1,
      asOf: query.data.baseAsOf,
    });
  }, [query.data]);
  useEffect(() => () => resetDisplayBase(), []);
  return <>{children}</>;
}
