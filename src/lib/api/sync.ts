import { ERRORS, friendlyError, rawFetch, uiLang } from "./core";

type SyncEventType =
  | "plan"
  | "provider-start"
  | "provider-done"
  | "provider-2fa-needed"
  | "provider-2fa-submitted"
  | "provider-2fa-manual"
  | "stage"
  | "complete"
  | "error";

export interface SyncProgressEvent {
  type: SyncEventType;
  data: Record<string, unknown>;
}

export function startSync(
  credentialId: number | undefined,
  onEvent: (event: SyncProgressEvent) => void,
): { cancel: () => void } {
  const controller = new AbortController();

  void (async () => {
    try {
      const res = await rawFetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentialId != null ? { credentialId } : {}),
        signal: controller.signal,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        onEvent({ type: "error", data: { message: friendlyError(res.status, text) } });
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        onEvent({ type: "error", data: { message: ERRORS[uiLang()].streamLost } });
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      // A stream that stops without "complete" means the sync died mid-way; otherwise the UI spins forever.
      let settled = false;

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
              if (currentEvent === "complete" || currentEvent === "error") settled = true;
              onEvent({ type: currentEvent as SyncProgressEvent["type"], data });
            } catch {
              // skip malformed JSON
            }
            currentEvent = "";
          }
        }
      }
      if (!settled) onEvent({ type: "error", data: { message: ERRORS[uiLang()].streamLost } });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      onEvent({
        type: "error",
        data: { message: ERRORS[uiLang()].streamLost },
      });
    }
  })();

  return { cancel: () => controller.abort() };
}
