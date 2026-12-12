import type { Profile } from "../types";
import { fetchJSON } from "./core";

export function listProfiles() {
  return fetchJSON<Profile[]>("/api/profiles");
}

export function saveProfile(
  id: number | null,
  name: string,
  avatar: {
    avatarEmoji?: string | null;
    avatarColor?: string | null;
    avatarPet?: import("../profile-avatar").ProfilePip | null;
    avatarPhoto?: string | null;
  } = {},
) {
  return fetchJSON<Profile>(id == null ? "/api/profiles" : `/api/profiles/${id}`, {
    method: id == null ? "POST" : "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, ...avatar }),
  });
}

export function deleteProfile(id: number) {
  return fetchJSON<{ success: boolean }>(`/api/profiles/${id}`, { method: "DELETE" });
}
