import { ApiError, fetchJSON } from "@/lib/api/core";
import { randomId } from "@/lib/random-id";
import { getActiveProfileIdSync, getActiveWorkspaceIdSync } from "@/lib/workspace-store";
import type { OfflineMethod } from "@penny/offline-client";
import { emitOfflineQueueChange, getOfflineQueue } from "./singleton";

export type MutationResult<T> = { queued: true; id: string } | { queued: false; data: T };

const CAPTURED_HEADERS = ["content-type", "x-workspace-id", "x-profile-id"];

function captureHeaders(headers: Headers): Record<string, string> {
  const captured: Record<string, string> = {};
  for (const name of CAPTURED_HEADERS) {
    const value = headers.get(name);
    if (value) captured[name] = value;
  }
  return captured;
}

/**
 * Runs a first-party JSON mutation now, or stores it in the durable queue when the browser is
 * offline or the request fails with a network error. The same idempotency key is used for the
 * immediate attempt and the replay, so the server never applies the change twice.
 */
export async function mutateWithOfflineQueue<T>(
  url: string,
  init: RequestInit | undefined,
  options: { label: string },
): Promise<MutationResult<T>> {
  if (init?.body != null && typeof init.body !== "string") {
    throw new Error("Offline mutations require a JSON string body");
  }
  const method = (init?.method ?? "POST").toUpperCase() as OfflineMethod;
  const headers = new Headers(init?.headers);
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  const workspaceId = getActiveWorkspaceIdSync();
  if (workspaceId != null && !headers.has("x-workspace-id")) {
    headers.set("x-workspace-id", String(workspaceId));
  }
  const profileId = getActiveProfileIdSync();
  if (profileId != null && !headers.has("x-profile-id")) {
    headers.set("x-profile-id", String(profileId));
  }
  const idempotencyKey = headers.get("idempotency-key")?.trim() || randomId();
  headers.set("idempotency-key", idempotencyKey);
  const prepared: RequestInit = { ...init, method, headers };

  const enqueue = async (): Promise<MutationResult<T>> => {
    const queued = await getOfflineQueue().enqueue(
      {
        url,
        method,
        body: typeof init?.body === "string" ? init.body : null,
        headers: captureHeaders(headers),
        label: options.label,
      },
      idempotencyKey,
    );
    emitOfflineQueueChange();
    return { queued: true, id: queued.id };
  };

  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (offline) return enqueue();

  try {
    const data = await fetchJSON<T>(url, prepared);
    return { queued: false, data };
  } catch (error) {
    if (error instanceof ApiError && error.status === "network") return enqueue();
    throw error;
  }
}
