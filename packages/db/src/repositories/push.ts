import { withWorkspace, type SqlClient } from "../client";

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}

export interface PushSubscriptionRecord extends PushSubscriptionInput {
  id: string;
  createdAt: string;
  lastSeenAt: string;
}

/** A household rarely needs more browsers than this; the cap bounds the work of one test send. */
export const MAX_PUSH_SUBSCRIPTIONS = 10;

/**
 * Stores or refreshes one browser push subscription for a workspace. Returns false when the
 * workspace is already at the cap and this endpoint is new: the caller answers 429 instead of
 * growing an unbounded notification fan-out.
 */
export async function savePushSubscription(
  client: SqlClient,
  workspaceId: string,
  input: PushSubscriptionInput,
): Promise<boolean> {
  const row = await withWorkspace(client, workspaceId, (tx) =>
    tx.get<{ id: string }>(
      `INSERT INTO push_subscriptions (workspace_id, endpoint, p256dh, auth, user_agent)
     SELECT $1, $2, $3, $4, $5
      WHERE (SELECT count(*) FROM push_subscriptions WHERE workspace_id = $1) < $6
         OR EXISTS (
              SELECT 1 FROM push_subscriptions
               WHERE workspace_id = $1 AND endpoint = $2
            )
     ON CONFLICT (workspace_id, endpoint) DO UPDATE
       SET p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           user_agent = EXCLUDED.user_agent,
           last_seen_at = now()
     RETURNING id`,
      [
        workspaceId,
        input.endpoint,
        input.p256dh,
        input.auth,
        input.userAgent ?? null,
        MAX_PUSH_SUBSCRIPTIONS,
      ],
    ),
  );
  return Boolean(row);
}

export async function deletePushSubscription(
  client: SqlClient,
  workspaceId: string,
  endpoint: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, (tx) =>
    tx.query("DELETE FROM push_subscriptions WHERE workspace_id = $1 AND endpoint = $2", [
      workspaceId,
      endpoint,
    ]),
  );
}

export async function listPushSubscriptions(
  client: SqlClient,
  workspaceId: string,
): Promise<PushSubscriptionRecord[]> {
  return withWorkspace(client, workspaceId, (tx) =>
    tx.all<PushSubscriptionRecord>(
      `SELECT id, endpoint, p256dh, auth, user_agent AS "userAgent",
            created_at::text AS "createdAt", last_seen_at::text AS "lastSeenAt"
     FROM push_subscriptions WHERE workspace_id = $1 ORDER BY created_at`,
      [workspaceId],
    ),
  );
}
