"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { getCurrencies } from "@/lib/api";
import { resetDisplayBase, setDisplayBase } from "@/lib/money";

/**
 * Loads the selected base currency once and keeps `shekels()` in sync. Amounts stay normalized to
 * ILS; only the display is converted, so every screen and report uses the same factor. A base with
 * no rate falls back to ILS instead of showing zero. The v3 runtime is PostgreSQL-only and never
 * calls the legacy SQLite currencies endpoint from the shared root provider.
 */
export function BaseCurrencyProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const v3 = pathname === "/v3" || pathname.startsWith("/v3/");
  const query = useQuery({
    queryKey: ["base-currency"],
    queryFn: getCurrencies,
    staleTime: 5 * 60_000,
    enabled: !v3,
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
