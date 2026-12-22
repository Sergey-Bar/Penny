import "server-only";

import fs from "node:fs";
import path from "node:path";
import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import {
  MAX_PUSH_SUBSCRIPTIONS,
  deletePushSubscription,
  getAppSettings,
  listPushSubscriptions,
} from "@penny/db";
import { isAllowedPushEndpoint } from "@/lib/push-endpoint";
import { isWithinQuietHours } from "@/lib/quiet-hours";
import { dataDir } from "@/server/lib/data-dir";
import { v3Database } from "@/server/v3/db";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

let cached: VapidKeys | null = null;

function keyFile(): string {
  return path.join(dataDir(), "push-vapid.json");
}

/** Generates the VAPID pair once per data directory; never shipped with the app. */
export function vapidKeys(): VapidKeys {
  if (cached) return cached;
  const file = keyFile();
  if (fs.existsSync(file)) {
    // The file may predate the 0600 write or have been copied with a looser mode.
    try {
      fs.chmodSync(file, 0o600);
    } catch {
      // A read-only or non-POSIX filesystem cannot tighten the mode; reading still works.
    }
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<VapidKeys>;
    if (parsed.publicKey && parsed.privateKey) {
      cached = { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      return cached;
    }
  }
  const generated = generateVAPIDKeys();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, `${JSON.stringify(generated, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Same non-POSIX caveat as above.
  }
  cached = generated;
  return cached;
}

export function publicVapidKey(): string {
  return vapidKeys().publicKey;
}

/**
 * Only the notification fields cross the wire. Amounts, account names, merchant names and
 * identifiers must never leave the server in a push payload; a caller that passes extra fields
 * gets them dropped here rather than trusting every future call site.
 */
export function safePushPayload(payload: PushPayload): PushPayload {
  const safe: PushPayload = {
    title: String(payload.title ?? "").slice(0, 120),
    body: String(payload.body ?? "").slice(0, 512),
  };
  if (
    typeof payload.url === "string" &&
    payload.url.startsWith("/") &&
    !payload.url.startsWith("//")
  )
    safe.url = payload.url.slice(0, 512);
  if (typeof payload.tag === "string") safe.tag = payload.tag.slice(0, 64);
  return safe;
}

function configure(): void {
  const keys = vapidKeys();
  setVapidDetails("mailto:push@penny.local", keys.publicKey, keys.privateKey);
}

export async function sendPush(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: PushPayload,
): Promise<void> {
  if (!isAllowedPushEndpoint(subscription.endpoint))
    throw new Error("Push endpoint is not an allowed provider");
  configure();
  await sendNotification(
    {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    },
    JSON.stringify(safePushPayload(payload)),
    { TTL: 60 * 60 * 24 },
  );
}

/**
 * Sends one notification to every browser in the workspace and drops expired endpoints. Endpoints
 * outside the provider allowlist are skipped rather than POSTed to, and the fan-out is capped even
 * if older rows predate the subscription cap.
 */
export async function sendPushToWorkspace(
  workspaceId: string,
  payload: PushPayload,
  options: { now?: Date; ignoreQuietHours?: boolean } = {},
): Promise<{ sent: number; removed: number; skipped: number; quiet?: boolean }> {
  const db = v3Database();
  if (!db) return { sent: 0, removed: 0, skipped: 0 };
  // Quiet hours apply to every remote channel, not only the Telegram bot: a push that lands at
  // 02:00 is the same interruption whether it came from the outbox or the test button.
  if (!options.ignoreQuietHours) {
    try {
      const settings = await getAppSettings(db, workspaceId);
      if (
        settings.notifyQuietEnabled &&
        isWithinQuietHours(
          options.now ?? new Date(),
          settings.notifyQuietStart,
          settings.notifyQuietEnd,
        )
      )
        return { sent: 0, removed: 0, skipped: 0, quiet: true };
    } catch {
      // Settings unavailable is not a reason to drop a notification; proceed with the fan-out.
    }
  }
  const subscriptions = (await listPushSubscriptions(db, workspaceId)).slice(
    0,
    MAX_PUSH_SUBSCRIPTIONS,
  );
  let sent = 0;
  let removed = 0;
  let skipped = 0;
  for (const subscription of subscriptions) {
    if (!isAllowedPushEndpoint(subscription.endpoint)) {
      skipped += 1;
      continue;
    }
    try {
      await sendPush(subscription, payload);
      sent += 1;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await deletePushSubscription(db, workspaceId, subscription.endpoint);
        removed += 1;
      } else {
        console.warn("[push] send failed", error instanceof Error ? error.message : error);
      }
    }
  }
  return { sent, removed, skipped };
}
