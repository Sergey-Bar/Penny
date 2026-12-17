import { fetchJSON } from "./core";

export interface PreferenceResponse {
  value: unknown;
  revision: number;
}

function profileHeader(profileId?: number | null): HeadersInit {
  return profileId == null ? {} : { "x-profile-id": String(profileId) };
}

export function getPreference(key: string, profileId?: number | null) {
  return fetchJSON<PreferenceResponse>(`/api/v3/preferences?key=${encodeURIComponent(key)}`, {
    headers: profileHeader(profileId),
  });
}

export function setPreference(
  key: string,
  revision: number,
  value: unknown,
  profileId?: number | null,
) {
  return fetchJSON<{ revision: number }>("/api/v3/preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...profileHeader(profileId) },
    body: JSON.stringify({ key, revision, value }),
  });
}
