import "server-only";

import {
  createWebhookEndpointRecord,
  deleteWebhookEndpointRecord,
  enqueueWebhookDeliveries,
  failWebhookDelivery,
  getPendingWebhookDeliveryAttempts,
  listDueWebhookDeliveries,
  listWebhookDeliveryRecords,
  listWebhookEndpointRecords,
  markWebhookDeliveryDelivered,
  type WebhookEndpointRecord,
} from "@penny/db";
import { writeAudit } from "@/server/audit/audit";
import { requireV3Database } from "@/server/v3/db";
import {
  generateWebhookSecret,
  nextWebhookAttempt,
  normalizeWebhookEvents,
  validateWebhookUrl,
  webhookSignature,
  type WebhookEvent,
} from "@/lib/webhooks";

export interface WebhookEndpoint {
  id: number;
  url: string;
  secret: string;
  events: WebhookEvent[];
  active: boolean;
  createdAt: string;
}

export interface WebhookDelivery {
  id: number;
  endpointId: number;
  event: string;
  status: "pending" | "delivered" | "dead";
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
}

function endpointOf(row: WebhookEndpointRecord): WebhookEndpoint {
  let events: WebhookEvent[] = [];
  try {
    events = JSON.parse(row.eventsJson) as WebhookEvent[];
  } catch {
    events = [];
  }
  return {
    id: row.id,
    url: row.url,
    secret: row.secret,
    events,
    active: row.active === true,
    createdAt: row.createdAt,
  };
}

export async function listWebhookEndpoints(workspaceId: number): Promise<WebhookEndpoint[]> {
  const rows = await listWebhookEndpointRecords(requireV3Database(), workspaceId);
  return rows.map(endpointOf);
}

export async function registerWebhookEndpoint(
  workspaceId: number,
  input: { url: string; events: unknown },
): Promise<{ id: number; secret: string; url: string; events: WebhookEvent[] }> {
  const checked = validateWebhookUrl(input.url);
  if (!checked.ok) throw new Error(checked.error);
  const events = normalizeWebhookEvents(input.events);
  if (!events) throw new Error("Select at least one valid event");
  const secret = generateWebhookSecret();
  const url = checked.url.toString();
  const id = await createWebhookEndpointRecord(requireV3Database(), workspaceId, {
    url,
    secret,
    eventsJson: JSON.stringify(events),
  });
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "webhook.create",
    entityType: "webhook_endpoints",
    entityId: String(id),
    after: { url, events },
  });
  return { id, secret, url, events };
}

export async function deleteWebhookEndpoint(workspaceId: number, id: number): Promise<boolean> {
  const changed = await deleteWebhookEndpointRecord(requireV3Database(), workspaceId, id);
  if (changed)
    await writeAudit({
      workspaceId,
      actor: "user",
      action: "webhook.delete",
      entityType: "webhook_endpoints",
      entityId: String(id),
    });
  return changed;
}

/** Queues a stable event for every active subscribed endpoint. Returns delivery ids. */
export async function enqueueWebhookEvent(
  workspaceId: number,
  event: WebhookEvent,
  payload: Record<string, unknown>,
): Promise<number[]> {
  const body = JSON.stringify({ event, data: payload });
  return enqueueWebhookDeliveries(requireV3Database(), workspaceId, event, body);
}

export async function listWebhookDeliveries(
  workspaceId: number,
  limit = 100,
): Promise<WebhookDelivery[]> {
  const rows = await listWebhookDeliveryRecords(requireV3Database(), workspaceId, limit);
  return rows.map((row) => ({
    id: row.id,
    endpointId: row.endpointId,
    event: row.event,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.nextAttemptAt,
    lastError: row.lastError,
  }));
}

export async function recordDeliveryAttempt(
  workspaceId: number,
  deliveryId: number,
  outcome: { ok: boolean; error?: string; nowMs?: number },
): Promise<void> {
  const db = requireV3Database();
  const attemptsBefore = await getPendingWebhookDeliveryAttempts(db, workspaceId, deliveryId);
  if (attemptsBefore == null) return;
  const attempts = Number(attemptsBefore) + 1;
  if (outcome.ok) {
    await markWebhookDeliveryDelivered(db, workspaceId, deliveryId, attempts);
    return;
  }
  const next = nextWebhookAttempt(attempts, outcome.nowMs);
  await failWebhookDelivery(db, workspaceId, deliveryId, {
    attempts,
    status: next.retry ? "pending" : "dead",
    nextAttemptAt: next.nextAt,
    lastError: (outcome.error ?? "delivery failed").slice(0, 500),
  });
}

/** Delivers due pending webhooks with HMAC headers; failures follow backoff and dead-letter. */
export async function deliverDueWebhooks(
  workspaceId: number,
  fetcher: typeof fetch = fetch,
  now = new Date(),
): Promise<{ attempted: number; delivered: number; failed: number }> {
  const db = requireV3Database();
  const due = await listDueWebhookDeliveries(db, workspaceId, now.toISOString());
  let delivered = 0;
  let failed = 0;
  for (const delivery of due) {
    const safe = validateWebhookUrl(delivery.url);
    if (!safe.ok) {
      await recordDeliveryAttempt(workspaceId, delivery.id, {
        ok: false,
        error: safe.error,
        nowMs: now.getTime(),
      });
      failed++;
      continue;
    }
    const timestamp = Math.floor(now.getTime() / 1000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetcher(safe.url.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Penny-Event": delivery.event,
          "X-Penny-Delivery": String(delivery.id),
          "X-Penny-Signature": webhookSignature(delivery.secret, delivery.payloadJson, timestamp),
        },
        body: delivery.payloadJson,
        signal: controller.signal,
        redirect: "manual",
      });
      const ok = response.status >= 200 && response.status < 300;
      await recordDeliveryAttempt(workspaceId, delivery.id, {
        ok,
        error: ok ? undefined : `HTTP ${response.status}`,
        nowMs: now.getTime(),
      });
      if (ok) delivered++;
      else failed++;
    } catch (error) {
      await recordDeliveryAttempt(workspaceId, delivery.id, {
        ok: false,
        error: error instanceof Error ? error.message : "delivery failed",
        nowMs: now.getTime(),
      });
      failed++;
    } finally {
      clearTimeout(timer);
    }
  }
  return { attempted: due.length, delivered, failed };
}
