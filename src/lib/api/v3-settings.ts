import type { AppSettingsRecord } from "@penny/db";
import { fetchJSON } from "./core";

function profileHeader(profileId?: number | null): HeadersInit {
  return profileId == null ? {} : { "x-profile-id": String(profileId) };
}

export function getSettings(profileId?: number | null) {
  return fetchJSON<AppSettingsRecord>("/api/v3/settings", {
    headers: profileHeader(profileId),
  });
}

export function updateSettings(body: Record<string, unknown>, profileId?: number | null) {
  return fetchJSON<AppSettingsRecord>("/api/v3/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...profileHeader(profileId) },
    body: JSON.stringify(body),
  });
}
