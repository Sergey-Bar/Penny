import type { Workspace } from "../types";
import { fetchJSON } from "./core";

export function listWorkspaces() {
  return fetchJSON<Workspace[]>("/api/workspaces");
}

export function createWorkspace(
  name: string,
  avatar: { avatarEmoji?: string | null; avatarColor?: string | null } = {},
) {
  return fetchJSON<Workspace>("/api/workspaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, ...avatar }),
  });
}

/** @unfinished unused since 4447003 (2026-11-14) removed its last caller; kept for the owner to decide */
export function renameWorkspace(
  id: number,
  name: string,
  avatar: { avatarEmoji?: string | null; avatarColor?: string | null } = {},
) {
  return fetchJSON<Workspace>(`/api/workspaces/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, ...avatar }),
  });
}

/** @unfinished unused since 4447003 (2026-11-14) removed its last caller; kept for the owner to decide */
export function deleteWorkspace(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/workspaces/${id}`, {
    method: "DELETE",
  });
}

export interface WorkspaceSplitPreview {
  accounts: { total: number; moving: number; staying: number };
  transactions: { total: number; moving: number; staying: number };
  assets: { total: number; moving: number; staying: number };
  goals: { total: number; moving: number; staying: number };
  membersRemoved: { userId: number; name: string }[];
  warnings: string[];
}

export function previewWorkspaceSplit(accountIds: number[]) {
  return fetchJSON<{ preview: WorkspaceSplitPreview }>("/api/workspaces/split", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preview: true, accountIds }),
  });
}

export function applyWorkspaceSplit(accountIds: number[], name: string) {
  return fetchJSON<{ workspaceId: number; workspaceName: string; moved: WorkspaceSplitPreview }>(
    "/api/workspaces/split",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountIds, name }),
    },
  );
}

export interface ManagedPersonRow {
  id: number;
  workspaceId: number;
  personName: string;
  guardianRole: "viewer" | "editor" | "guardian";
  poaDate: string | null;
  poaStatus: "none" | "pending" | "active" | "expired";
  reviewDate: string | null;
  reminder: { due: boolean; reason: string; daysLeft: number | null };
}

export function getManagedPeople() {
  return fetchJSON<{ people: ManagedPersonRow[] }>("/api/managed");
}

export function createManagedPerson(body: {
  personName: string;
  poaDate?: string;
  poaStatus?: string;
  reviewDate?: string;
}) {
  return fetchJSON<{ person: ManagedPersonRow }>("/api/managed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
