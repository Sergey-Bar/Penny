import { useQuery } from "@tanstack/react-query";
import { fetchJSON } from "@/lib/api";
import type { PipConsent } from "@/lib/pip";

interface PipStatus {
  enabled: boolean;
  provider: string | null;
  model: string | null;
  scopes: string[];
  consent: PipConsent[];
}

/** Whether Pip is on, which model answers, and what it may send. One cache entry for every screen that asks. */
export function usePipStatus() {
  return useQuery({
    queryKey: ["pip-status"],
    queryFn: async (): Promise<PipStatus> => {
      const data = await fetchJSON<Partial<PipStatus>>("/api/pip/status");
      return {
        enabled: data.enabled === true,
        provider: data.provider ?? null,
        model: data.model ?? null,
        scopes: data.scopes ?? [],
        consent: data.consent ?? [],
      };
    },
  });
}
