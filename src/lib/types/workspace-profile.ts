export interface Workspace {
  id: number;
  name: string;
  slug: string;
  avatarEmoji: string | null;
  avatarColor: string | null;
  /** An isolated sample workspace; never touches the real household or any external service. */
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A person using the household: name, avatar and UI preferences. All profiles share workspaceId's data. */
export interface Profile {
  id: number;
  workspaceId: number;
  name: string;
  avatarEmoji: string | null;
  avatarColor: string | null;
  /** The profile's own Pip; null = not picked yet (the legacy art avatar shows). */
  avatarPet: import("../profile-avatar").ProfilePip | null;
  /** An uploaded picture (small JPEG data URL); null = the initial on avatarColor. */
  avatarPhoto: string | null;
  /** True when this profile belongs to the isolated demo workspace. */
  workspaceIsDemo: boolean;
  createdAt: string;
}
