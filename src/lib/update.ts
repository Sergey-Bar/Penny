import { isNewer } from "./version";

export interface UpdateOffer {
  current: string;
  latest: string;
  url: string;
  install: "desktop" | "docker" | "source";
}

/**
 * One validated view of the update payload for every surface. Unknown install kinds fall back to
 * source instructions, and equal/older/malformed payloads are not offers at all.
 */
export function parseUpdateOffer(value: unknown): UpdateOffer | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const current = typeof raw.current === "string" ? raw.current.trim() : "";
  const latest = typeof raw.latest === "string" ? raw.latest.trim() : "";
  const url = typeof raw.url === "string" ? raw.url.trim() : "";
  if (!current || !latest || !url) return null;
  if (latest === current || !isNewer(latest, current)) return null;
  const install: UpdateOffer["install"] =
    raw.install === "desktop" || raw.install === "docker" ? raw.install : "source";
  return { current, latest, url, install };
}
