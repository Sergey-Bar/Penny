import type { AppSettings } from "../types";
import { getActiveWorkspaceIdSync } from "../workspace-store";
import { ERRORS, fetchJSON, friendlyError, rawFetch, uiLang } from "./core";

export function saveAIConfig(config: {
  provider: AppSettings["aiProvider"];
  apiKey?: string;
  ollamaUrl?: string;
  ollamaModel?: string;
}) {
  return fetchJSON<{ success: boolean }>("/api/setup/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
}

export function getAIKeyStatus() {
  return fetchJSON<{ hasClaudeKey: boolean; hasOpenAIKey?: boolean }>("/api/setup/ai");
}

export function getSettings() {
  return fetchJSON<AppSettings>("/api/settings");
}

export function updateSettings(settings: Partial<AppSettings>) {
  return fetchJSON<AppSettings>("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

interface PullProgress {
  status: string;
  digest?: string;
  total?: number;
  completed?: number;
  speed?: number;
  etaSeconds?: number | null;
}

export interface PullEvent {
  type: "progress" | "complete" | "error";
  data: PullProgress & { message?: string };
}

export function listOllamaModels(url?: string) {
  const qs = url ? `?url=${encodeURIComponent(url)}` : "";
  // The page sends no Referer (Referrer-Policy: no-referrer), but the proxy origin-checks this GET; send it same-origin only.
  return fetchJSON<{ models: string[]; error?: string }>(`/api/ai/ollama/models${qs}`, {
    referrerPolicy: "same-origin",
  });
}

export function pullOllamaModel(
  model: string,
  url: string | undefined,
  onEvent: (event: PullEvent) => void,
): { cancel: () => void } {
  const controller = new AbortController();

  void (async () => {
    try {
      const res = await rawFetch("/api/ai/ollama/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, url }),
        signal: controller.signal,
      });

      if (!res.ok) {
        onEvent({
          type: "error",
          data: {
            status: "error",
            message: friendlyError(res.status, await res.text().catch(() => "")),
          },
        });
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        onEvent({ type: "error", data: { status: "error", message: ERRORS[uiLang()].streamLost } });
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        let currentEvent = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith("data: ") && currentEvent) {
            try {
              const data = JSON.parse(line.slice(6));
              onEvent({ type: currentEvent as PullEvent["type"], data });
            } catch {
              // skip
            }
            currentEvent = "";
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      onEvent({
        type: "error",
        data: { status: "error", message: ERRORS[uiLang()].streamLost },
      });
    }
  })();

  return { cancel: () => controller.abort() };
}

export function getPreference(
  key: string,
  workspaceId: number | null = getActiveWorkspaceIdSync(),
) {
  return fetchJSON<{ value: unknown; revision: number }>(
    `/api/preferences?key=${encodeURIComponent(key)}`,
    { headers: { "x-workspace-id": workspaceId == null ? "" : String(workspaceId) } },
  );
}
export function putPreference(
  key: string,
  value: unknown,
  revision: number,
  workspaceId: number | null = getActiveWorkspaceIdSync(),
) {
  return fetchJSON<{ revision: number }>("/api/preferences", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "x-workspace-id": workspaceId == null ? "" : String(workspaceId),
    },
    body: JSON.stringify({ key, value, revision }),
  });
}

export type AccessPayload = {
  enabled: boolean;
  user: { id: number; name: string; username: string; isAdmin: boolean } | null;
  twoFactor: { enabled: boolean; recoveryCodesLeft: number; enabledAt: string | null } | null;
  users: { id: number; name: string; username: string; isAdmin: number; disabled: number }[];
  members: { userId: number; workspaceId: number; role: "viewer" | "editor" }[];
  audit: {
    id: number;
    name: string;
    action: string;
    workspaceId: number | null;
    createdAt: string;
  }[];
};
export function getAccess() {
  return fetchJSON<AccessPayload>("/api/access");
}
export function accessAction(body: Record<string, unknown>) {
  return fetchJSON<{
    success?: boolean;
    id?: number;
    twoFactor?: boolean;
    challenge?: string;
    secret?: string;
    otpauthUrl?: string;
    recoveryCodes?: string[];
  }>("/api/access", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function getInstalledAgents() {
  return fetchJSON<Record<"codex" | "gemini" | "opencode" | "kilo", boolean>>("/api/ai/agents");
}

export function saveAiConfig(body: Record<string, unknown>) {
  return fetchJSON<{ success: boolean }>("/api/setup/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function testAiConfig(body: Record<string, unknown>) {
  return fetchJSON<{ ok: boolean; mappings?: number }>("/api/setup/ai/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
