"use client";

import { useSyncExternalStore } from "react";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

// The browser may offer installation before Settings mounts. Keep that single-use
// event for this document only, including across client-side navigation.
let offer: InstallEvent | null = null;
let installed = false;
const subscribers = new Set<() => void>();
function notify() {
  for (const listener of subscribers) listener();
}
function capture(event: Event) {
  event.preventDefault();
  if (installed) return;
  offer = event as InstallEvent;
  notify();
}
function done() {
  installed = true;
  offer = null;
  notify();
}

function subscribe(listener: () => void) {
  subscribers.add(listener);
  window.addEventListener("beforeinstallprompt", capture);
  // Installation can finish on a route without a mounted prompt or Settings card.
  if (!installed) window.addEventListener("appinstalled", done, { once: true });
  return () => {
    subscribers.delete(listener);
    if (!subscribers.size) {
      window.removeEventListener("beforeinstallprompt", capture);
    }
  };
}
const idle = () => false as const;
export function useInstallOffer() {
  return useSyncExternalStore(
    subscribe,
    () => (installed ? "installed" : offer ? "available" : false),
    idle,
  );
}
export async function requestInstall() {
  const event = offer;
  if (!event) return;
  offer = null;
  notify();
  await event.prompt();
}
