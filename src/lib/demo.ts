"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchJSON } from "./api";
import { setActiveProfile } from "./workspace-store";
import type { Profile, Workspace } from "./types";

interface DemoState {
  available: boolean;
  active: boolean;
  readOnly?: boolean;
  workspaceId: number | null;
  profiles: Profile[];
}

export interface DemoSwitch {
  workspace: Workspace;
  profile: Profile;
}

/** The demo's current availability and profiles; never starts anything. */
function getDemoState(): Promise<DemoState> {
  return fetchJSON<DemoState>("/api/demo");
}

export function useDemoState() {
  return useQuery({ queryKey: ["demo"], queryFn: getDemoState, staleTime: 30_000 });
}

/** Starts (or resets) the isolated demo workspace and makes its first profile active. */
export async function startDemo(reset = false): Promise<DemoSwitch> {
  const result = await fetchJSON<DemoSwitch>(reset ? "/api/demo/reset" : "/api/demo", {
    method: "POST",
  });
  setActiveProfile(result.profile);
  return result;
}
