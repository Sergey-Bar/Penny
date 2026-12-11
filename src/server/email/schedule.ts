import "server-only";

import { isKeyLocked } from "@/server/lib/encryption";
import { logError } from "@/server/lib/log";
import { getEmailIngestConfig } from "./config";
import { pollEmail } from "./poll";

/* v8 ignore start -- timer wiring; the poll logic is tested directly in tests/email-ingest.test.ts */
const EVERY_MS = 5 * 60_000;
const FIRST_DELAY_MS = 20_000;
let timer: NodeJS.Timeout | null = null;
let first: NodeJS.Timeout | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return;
  let config;
  try {
    if (isKeyLocked()) return;
    config = getEmailIngestConfig();
  } catch {
    return; // Locked or unreadable: the settings screen reports it.
  }
  if (!config?.enabled) return;
  running = true;
  try {
    await pollEmail({ config });
  } catch (error) {
    logError("email/ingest/schedule", error);
  } finally {
    running = false;
  }
}

/** Starts the local mailbox poll; the interval is unref'd so it never keeps a script alive. */
export function initEmailIngestSchedule(): void {
  if (timer) return;
  timer = setInterval(() => void tick(), EVERY_MS);
  timer.unref?.();
  first = setTimeout(() => void tick(), FIRST_DELAY_MS);
  first.unref?.();
}

export function stopEmailIngestSchedule(): void {
  if (timer) clearInterval(timer);
  if (first) clearTimeout(first);
  timer = null;
  first = null;
}
/* v8 ignore stop */
