import { describe, expect, it } from "vitest";
import {
  AVATAR_CATEGORIES,
  AVATAR_GALLERY,
  AVATAR_GALLERY_IDS,
  avatarGalleryItem,
  galleryCategories,
  surpriseAvatar,
} from "@/lib/avatar-gallery";
import { AVATAR_DRAWINGS } from "@/components/profiles/avatar-drawings";
import { AVATAR_ART, avatarArtId, parseAvatar } from "@/lib/profile-avatar";

describe("avatar gallery", () => {
  it("offers 72 unique ids, all short enough for the stored field", () => {
    expect(AVATAR_GALLERY).toHaveLength(72);
    expect(new Set(AVATAR_GALLERY_IDS).size).toBe(72);
    for (const id of AVATAR_GALLERY_IDS) {
      expect(id).toMatch(/^[a-z0-9]{1,6}$/);
      expect(AVATAR_ART).toContain(id);
      expect(avatarArtId(`@${id}`)).toBe(id);
      expect(parseAvatar({ avatarEmoji: `@${id}` })).toEqual({ avatarEmoji: `@${id}` });
    }
  });

  it("keeps at least eight tiles in every category", () => {
    for (const category of AVATAR_CATEGORIES) {
      expect(galleryCategories().find((c) => c.id === category)?.count).toBeGreaterThanOrEqual(8);
    }
    expect(AVATAR_GALLERY.every((item) => AVATAR_CATEGORIES.includes(item.category))).toBe(true);
  });

  it("draws every id, each with a picture of its own", () => {
    expect(Object.keys(AVATAR_DRAWINGS).sort()).toEqual([...AVATAR_GALLERY_IDS].sort());
    const pictures = AVATAR_GALLERY_IDS.map((id) => JSON.stringify(AVATAR_DRAWINGS[id].shapes));
    expect(new Set(pictures).size).toBe(72);
  });

  it("resolves only real gallery ids", () => {
    expect(avatarGalleryItem("fox")?.glyph).toBe("fox");
    expect(avatarGalleryItem("not-there")).toBeNull();
    expect(avatarGalleryItem(null)).toBeNull();
    expect(avatarArtId("@ghost")).toBe("ghost");
    expect(avatarArtId("@nope")).toBeNull();
  });

  it("surprise picks deterministically from the gallery", () => {
    expect(surpriseAvatar(0).id).toBe(AVATAR_GALLERY[0].id);
    expect(surpriseAvatar(0.999999).id).toBe(AVATAR_GALLERY[AVATAR_GALLERY.length - 1].id);
  });

  it("rejects ids over the storage boundary", () => {
    expect(parseAvatar({ avatarEmoji: "@12345678" })).toHaveProperty("error");
  });
});
