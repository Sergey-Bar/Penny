"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { SyncButton } from "@/components/dashboard/sync-button";

/** Sync now (which also categorizes). Lives in Settings › Connections; "?sync=1" (onboarding, the stale-data nudge) starts it right away. */
export function SyncActions() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const autoStart = params.get("sync") === "1";
  // Everything on screen can change after a sync or a categorize run.
  const refresh = useCallback(() => queryClient.invalidateQueries(), [queryClient]);

  // The request has been handed to SyncButton; clear it so returning to this tab does not sync again.
  useEffect(() => {
    if (!autoStart) return;
    const query = new URLSearchParams(params);
    query.delete("sync");
    router.replace(`${pathname}${query.size ? `?${query}` : ""}`);
  }, [autoStart, params, pathname, router]);

  return (
    // Sync also categorizes new transactions, so there is no separate categorize button.
    <SyncButton onComplete={refresh} autoStart={autoStart} showLabel={false} />
  );
}
