import "server-only";

import { insertAuditLog } from "@penny/db";
import { currentRequestId } from "@/server/lib/request-context";
import { requireV3Database } from "@/server/v3/db";

const MAX_JSON = 4096;

function redactValue(key: string, value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (/pass(word)?|secret|token|auth|key|cookie|credential|account.?number/i.test(key))
    return "[redacted]";
  if (typeof value === "string") return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  if (Array.isArray(value))
    return value.slice(0, 50).map((item) => redactValue(key, item, depth + 1));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([childKey, child]) => [
        childKey,
        redactValue(childKey, child, depth + 1),
      ]),
    );
  return value;
}

function encode(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  try {
    const json = JSON.stringify(redactValue("", value));
    // PostgreSQL stores the payload as jsonb, so an oversized payload is kept as a bounded JSON
    // string rather than an invalid truncated document.
    return json.length > MAX_JSON ? JSON.stringify(`${json.slice(0, MAX_JSON)}…`) : json;
  } catch {
    return null;
  }
}

export interface AuditInput {
  workspaceId?: number | null;
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  amountCents?: number | null;
}

/** Append-only audit row. A failure is swallowed: the operation itself already succeeded. */
export async function writeAudit(input: AuditInput): Promise<void> {
  try {
    await insertAuditLog(requireV3Database(), {
      workspaceId: input.workspaceId ?? null,
      actor: input.actor.slice(0, 80),
      action: input.action.slice(0, 120),
      entityType: input.entityType.slice(0, 80),
      entityId: input.entityId == null ? null : String(input.entityId).slice(0, 120),
      requestId: currentRequestId() ?? null,
      beforeJson: encode(input.before),
      afterJson: encode(input.after),
      amountCents: Number.isSafeInteger(input.amountCents) ? input.amountCents : null,
    });
  } catch {
    // Auditing must never fail the change it records.
  }
}
