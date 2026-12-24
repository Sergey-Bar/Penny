import "server-only";

import { getDb } from "@/server/db";
import { writeAudit } from "@/server/audit/audit";
import { envelope, openEnvelope } from "@/server/email/config";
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
  events: WebhookEvent[];
  active: boolean;
  createdAt: string;
}

interface EndpointRow {
  id: number;
  url: string;
  eventsJson: string;
  active: number;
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

function endpointOf(row: EndpointRow): WebhookEndpoint {
  let events: WebhookEvent[] = [];
  try {
    events = JSON.parse(row.eventsJson) as WebhookEvent[];
  } catch {
    events = [];
  }
  return {
    id: row.id,
    url: row.url,
    events,
    active: row.active === 1,
    createdAt: row.createdAt,
  };
}

export function listWebhookEndpoints(workspaceId: number): WebhookEndpoint[] {
  return (
    getDb()
      .prepare(
        `SELECT id, url, events_json AS eventsJson, active, created_at AS createdAt
           FROM webhook_endpoints WHERE workspace_id = ? ORDER BY id DESC`,
      )
      .all(workspaceId) as EndpointRow[]
  ).map(endpointOf);
}

export function registerWebhookEndpoint(
  workspaceId: number,
  input: { url: string; events: unknown },
): { id: number; secret: string; url: string; events: WebhookEvent[] } {
  const checked = validateWebhookUrl(input.url);
  if (!checked.ok) throw new Error(checked.error);
  const events = normalizeWebhookEvents(input.events);
  if (!events) throw new Error("Select at least one valid event");
  const secret = generateWebhookSecret();
  const id = getDb()
    .prepare(
      `INSERT INTO webhook_endpoints (workspace_id, url, secret, events_json)
       VALUES (?, ?, ?, ?)`,
    )
    .run(workspaceId, checked.url.toString(), envelope(secret), JSON.stringify(events))
    .lastInsertRowid as number;
  writeAudit({
    workspaceId,
    actor: "user",
    action: "webhook.create",
    entityType: "webhook_endpoints",
    entityId: String(id),
    after: { url: checked.url.toString(), events },
  });
  return { id, secret, url: checked.url.toString(), events };
}

export function deleteWebhookEndpoint(workspaceId: number, id: number): boolean {
  const changed = getDb()
    .prepare("DELETE FROM webhook_endpoints WHERE id = ? AND workspace_id = ?")
    .run(id, workspaceId).changes;
  if (changed > 0)
    writeAudit({
      workspaceId,
      actor: "user",
      action: "webhook.delete",
      entityType: "webhook_endpoints",
      entityId: String(id),
    });
  return changed > 0;
}

/** Queues a stable event for every active subscribed endpoint. Returns delivery ids. */
export function enqueueWebhookEvent(
  workspaceId: number,
  event: WebhookEvent,
  payload: Record<string, unknown>,
): number[] {
  const db = getDb();
  const body = JSON.stringify({ event, data: payload });
  const ids: number[] = [];
  db.transaction(() => {
    for (const endpoint of listWebhookEndpoints(workspaceId)) {
      if (!endpoint.active || !endpoint.events.includes(event)) continue;
      const id = db
        .prepare(
          `INSERT INTO webhook_deliveries (workspace_id, endpoint_id, event, payload_json)
           VALUES (?, ?, ?, ?)`,
        )
        .run(workspaceId, endpoint.id, event, body).lastInsertRowid as number;
      ids.push(id);
    }
  })();
  return ids;
}

export function listWebhookDeliveries(workspaceId: number, limit = 100): WebhookDelivery[] {
  return getDb()
    .prepare(
      `SELECT id, endpoint_id AS endpointId, event, status, attempts,
              next_attempt_at AS nextAttemptAt, last_error AS lastError
         FROM webhook_deliveries WHERE workspace_id = ? ORDER BY id DESC LIMIT ?`,
    )
    .all(workspaceId, Math.max(1, Math.min(500, limit))) as WebhookDelivery[];
}

export function recordDeliveryAttempt(
  workspaceId: number,
  deliveryId: number,
  outcome: { ok: boolean; error?: string; nowMs?: number },
): void {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT attempts FROM webhook_deliveries WHERE id = ? AND workspace_id = ? AND status = 'pending'`,
    )
    .get(deliveryId, workspaceId) as { attempts: number } | undefined;
  if (!row) return;
  const attempts = row.attempts + 1;
  if (outcome.ok) {
    db.prepare(
      `UPDATE webhook_deliveries SET status = 'delivered', attempts = ?, delivered_at = datetime('now')
        WHERE id = ? AND workspace_id = ?`,
    ).run(attempts, deliveryId, workspaceId);
    return;
  }
  const next = nextWebhookAttempt(attempts, outcome.nowMs);
  db.prepare(
    `UPDATE webhook_deliveries SET attempts = ?, status = ?, next_attempt_at = COALESCE(?, next_attempt_at),
            last_error = ? WHERE id = ? AND workspace_id = ?`,
  ).run(
    attempts,
    next.retry ? "pending" : "dead",
    // Same text form as datetime('now'): the due check compares these as strings.
    next.nextAt?.replace("T", " ").slice(0, 19) ?? null,
    (outcome.error ?? "delivery failed").slice(0, 500),
    deliveryId,
    workspaceId,
  );
}

/** Delivers due pending webhooks with HMAC headers; failures follow backoff and dead-letter. */
export async function deliverDueWebhooks(
  workspaceId: number,
  fetcher: typeof fetch = fetch,
  now = new Date(),
): Promise<{ attempted: number; delivered: number; failed: number }> {
  const db = getDb();
  const due = db
    .prepare(
      `SELECT d.id, d.event, d.payload_json AS payloadJson, e.url, e.secret
         FROM webhook_deliveries d
         JOIN webhook_endpoints e ON e.id = d.endpoint_id
        WHERE d.workspace_id = ? AND d.status = 'pending'
          AND d.next_attempt_at <= ?
        ORDER BY d.id LIMIT 50`,
    )
    .all(workspaceId, now.toISOString().replace("T", " ").slice(0, 19)) as {
    id: number;
    event: string;
    payloadJson: string;
    url: string;
    secret: string;
  }[];
  let delivered = 0;
  let failed = 0;
  for (const delivery of due) {
    const safe = validateWebhookUrl(delivery.url);
    if (!safe.ok) {
      recordDeliveryAttempt(workspaceId, delivery.id, {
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
          "X-Penny-Signature": webhookSignature(
            openEnvelope(delivery.secret),
            delivery.payloadJson,
            timestamp,
          ),
        },
        body: delivery.payloadJson,
        signal: controller.signal,
        redirect: "manual",
      });
      const ok = response.status >= 200 && response.status < 300;
      recordDeliveryAttempt(workspaceId, delivery.id, {
        ok,
        error: ok ? undefined : `HTTP ${response.status}`,
        nowMs: now.getTime(),
      });
      if (ok) delivered++;
      else failed++;
    } catch (error) {
      recordDeliveryAttempt(workspaceId, delivery.id, {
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
