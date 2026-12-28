import { otpTabHeaders } from "./otp-tab";
import { ERRORS, friendlyError, rawFetch, uiLang } from "./core";
import { readJsonEvents } from "./sse";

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
        headers: { "Content-Type": "application/json", ...otpTabHeaders() },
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

      // A sync that ends without a terminal event would leave the UI spinning.
      let settled = false;
      await readJsonEvents(reader, (event: SyncProgressEvent) => {
        if (event.type === "complete" || event.type === "error") settled = true;
        onEvent(event);
      });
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
