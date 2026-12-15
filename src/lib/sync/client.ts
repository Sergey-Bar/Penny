import {
  syncConflictResolutionResultSchema,
  syncConflictSchema,
  syncPullResponseSchema,
  syncPushResponseSchema,
  type SyncChangeDto,
  type SyncConflictDto,
  type SyncConflictResolution,
  type SyncConflictResolutionResult,
  type SyncPullResponse,
} from "@penny/contracts";
import { SyncTransportError, type PushOutcome, type SyncTransport } from "./queue";

const TIMEOUT_MS = 15_000;

function retryableStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 425 || status === 429 || status >= 500;
}

function invalid(message: string, details?: unknown): SyncTransportError {
  return new SyncTransportError(message, false, undefined, "invalid_response", details);
}

/**
 * HTTP client for the loopback sync API. One push carries one change so the queue can attribute a
 * result to an idempotency key exactly; the server accepts up to 500.
 */
export class SyncApiClient implements SyncTransport {
  private readonly baseUrl: string;

  constructor(
    baseUrl: string,
    private readonly token: string,
    private readonly deviceId: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async call(path: string, init: RequestInit): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/json",
          ...(init.headers ?? {}),
        },
        cache: "no-store",
        signal: controller.signal,
      });
      const text = await response.text();
      let body: unknown = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = null;
      }
      if (!response.ok) {
        const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
        throw new SyncTransportError(
          typeof record.error === "string"
            ? record.error
            : `sync request failed (${response.status})`,
          retryableStatus(response.status),
          response.status,
          typeof record.code === "string" ? record.code : undefined,
          body,
        );
      }
      return body;
    } catch (error) {
      if (error instanceof SyncTransportError) throw error;
      throw new SyncTransportError(
        error instanceof Error ? error.message : "sync network error",
        true,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async push(change: SyncChangeDto): Promise<PushOutcome> {
    const body = await this.call("/api/sync/push", {
      method: "POST",
      body: JSON.stringify({ deviceId: this.deviceId, changes: [change] }),
    });
    const parsed = syncPushResponseSchema.safeParse(body);
    if (!parsed.success) throw invalid("The sync push response is invalid", parsed.error);
    const result = parsed.data.results.find((row) => row.idempotencyKey === change.idempotencyKey);
    if (!result) throw invalid("The sync push response omitted the change", body);
    if (result.status === "review") {
      if (!result.conflictId) throw invalid("A review result has no conflict id", result);
      return { status: "review", conflictId: result.conflictId };
    }
    if (result.status === "rejected") return { status: "rejected" };
    return { status: "applied", seq: result.seq };
  }

  async pull(cursor = "0", limit = 200): Promise<SyncPullResponse> {
    const query = new URLSearchParams({ cursor, limit: String(limit) });
    const body = await this.call(`/api/sync/pull?${query}`, { method: "GET" });
    const parsed = syncPullResponseSchema.safeParse(body);
    if (!parsed.success) throw invalid("The sync pull response is invalid", parsed.error);
    return parsed.data;
  }

  async conflicts(): Promise<SyncConflictDto[]> {
    const body = await this.call("/api/sync/conflicts", { method: "GET" });
    if (
      !body ||
      typeof body !== "object" ||
      !Array.isArray((body as { conflicts?: unknown }).conflicts)
    ) {
      throw invalid("The conflict list is invalid", body);
    }
    return (body as { conflicts: unknown[] }).conflicts.map((row) => {
      const parsed = syncConflictSchema.safeParse(row);
      if (!parsed.success) throw invalid("A conflict row is invalid", parsed.error);
      return parsed.data;
    });
  }

  async resolve(
    conflictId: string,
    resolution: SyncConflictResolution["resolution"],
  ): Promise<SyncConflictResolutionResult> {
    const body = await this.call(`/api/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: "POST",
      body: JSON.stringify({ resolution }),
    });
    const parsed = syncConflictResolutionResultSchema.safeParse(body);
    if (!parsed.success) throw invalid("The resolution response is invalid", parsed.error);
    return parsed.data;
  }
}
