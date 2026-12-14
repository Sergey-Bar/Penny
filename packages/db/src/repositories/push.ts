import type { SqlClient } from "../client";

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

/** Stores or refreshes one browser push subscription for a workspace. */
export async function savePushSubscription(
  client: SqlClient,
  workspaceId: string,
  input: PushSubscriptionInput,
): Promise<void> {
  await client.query(
    `INSERT INTO push_subscriptions (workspace_id, endpoint, p256dh, auth, user_agent)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE
       SET workspace_id = EXCLUDED.workspace_id,
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           user_agent = EXCLUDED.user_agent,
           last_seen_at = now()`,
    [workspaceId, input.endpoint, input.p256dh, input.auth, input.userAgent ?? null],
  );
}

export async function deletePushSubscription(
  client: SqlClient,
  workspaceId: string,
  endpoint: string,
): Promise<void> {
  await client.query("DELETE FROM push_subscriptions WHERE workspace_id = $1 AND endpoint = $2", [
    workspaceId,
    endpoint,
  ]);
}

export async function listPushSubscriptions(
  client: SqlClient,
  workspaceId: string,
): Promise<PushSubscriptionRecord[]> {
  return client.all<PushSubscriptionRecord>(
    `SELECT id, endpoint, p256dh, auth, user_agent AS "userAgent",
            created_at::text AS "createdAt", last_seen_at::text AS "lastSeenAt"
     FROM push_subscriptions WHERE workspace_id = $1 ORDER BY created_at`,
    [workspaceId],
  );
}
