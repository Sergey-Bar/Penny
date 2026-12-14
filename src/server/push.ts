import "server-only";

import fs from "node:fs";
import path from "node:path";
import webpush from "web-push";
import { deletePushSubscription, listPushSubscriptions } from "@penny/db";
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
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<VapidKeys>;
    if (parsed.publicKey && parsed.privateKey) {
      cached = { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      return cached;
    }
  }
  const generated = webpush.generateVAPIDKeys();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, `${JSON.stringify(generated, null, 2)}\n`, { mode: 0o600 });
  cached = generated;
  return cached;
}

export function publicVapidKey(): string {
  return vapidKeys().publicKey;
}

function configure(): void {
  const keys = vapidKeys();
  webpush.setVapidDetails("mailto:push@penny.local", keys.publicKey, keys.privateKey);
}

export async function sendPush(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: PushPayload,
): Promise<void> {
  configure();
  await webpush.sendNotification(
    {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    },
    JSON.stringify(payload),
    { TTL: 60 * 60 * 24 },
  );
}

/** Sends one notification to every browser in the workspace and drops expired endpoints. */
export async function sendPushToWorkspace(
  workspaceId: string,
  payload: PushPayload,
): Promise<{ sent: number; removed: number }> {
  const db = v3Database();
  if (!db) return { sent: 0, removed: 0 };
  const subscriptions = await listPushSubscriptions(db, workspaceId);
  let sent = 0;
  let removed = 0;
  for (const subscription of subscriptions) {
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
  return { sent, removed };
}
