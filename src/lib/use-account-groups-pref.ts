"use client";

import { useQuery } from "@tanstack/react-query";
import { ACCOUNT_GROUPS, type AccountGroupKey } from "@/lib/account-groups";
import { loadPreference } from "@/lib/preference-sync";

const isGroup = (k: unknown): k is AccountGroupKey =>
  (ACCOUNT_GROUPS as readonly unknown[]).includes(k);
export type AccountGroupsPref = {
  hidden: AccountGroupKey[];
  moves: Record<number, AccountGroupKey>;
};

/** Which group each account is in (Settings > Account groups), saved under its first name. Unknown values are dropped. */
export function useAccountGroupsPref(): AccountGroupsPref {
  const q = useQuery({
    queryKey: ["preference", "sidebar-accounts"],
    queryFn: () => loadPreference("sidebar-accounts"),
  });
  const raw = (q.data ?? {}) as { hidden?: unknown; moves?: unknown };
  const hidden = Array.isArray(raw.hidden) ? raw.hidden.filter(isGroup) : [];
  const moves = Object.fromEntries(
    Object.entries(raw.moves && typeof raw.moves === "object" ? raw.moves : {}).filter(
      ([id, g]) => /^\d+$/.test(id) && isGroup(g),
    ),
  ) as Record<number, AccountGroupKey>;
  return { hidden, moves };
}
