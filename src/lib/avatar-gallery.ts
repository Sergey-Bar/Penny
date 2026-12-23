/**
 * The built-in avatar gallery: seven categories, 72 illustrated tiles, no network and no new
 * dependency. Every id is 1–6 characters and is stored as "@<id>" in the existing avatar column.
 */
export const AVATAR_CATEGORIES = [
  "animals",
  "people",
  "fantasy",
  "nature",
  "food",
  "objects",
  "abstract",
] as const;

export type AvatarCategory = (typeof AVATAR_CATEGORIES)[number];

export interface AvatarGalleryItem {
  id: string;
  category: AvatarCategory;
  labelKey: string;
  glyph: string;
}

const item = (id: string, category: AvatarCategory, glyph: string): AvatarGalleryItem => ({
  id,
  category,
  glyph,
  labelKey: `label_${id}`,
});

export const AVATAR_GALLERY: readonly AvatarGalleryItem[] = [
  item("fox", "animals", "fox"),
  item("bear", "animals", "bear"),
  item("cat", "animals", "cat"),
  item("owl", "animals", "owl"),
  item("frog", "animals", "frog"),
  item("panda", "animals", "panda"),
  item("bunny", "animals", "bunny"),
  item("peng", "animals", "penguin"),
  item("koala", "animals", "koala"),
  item("tiger", "animals", "tiger"),
  item("whale", "animals", "whale"),

  item("ada", "people", "ada"),
  item("leo", "people", "leo"),
  item("maya", "people", "maya"),
  item("noam", "people", "noam"),
  item("tamar", "people", "tamar"),
  item("dani", "people", "dani"),
  item("yoni", "people", "yoni"),
  item("roni", "people", "roni"),
  item("shira", "people", "shira"),
  item("ariel", "people", "ariel"),
  item("michal", "people", "michal"),

  item("dragon", "fantasy", "dragon"),
  item("robot", "fantasy", "robot"),
  item("ghost", "fantasy", "ghost"),
  item("alien", "fantasy", "alien"),
  item("wizard", "fantasy", "wizard"),
  item("uni", "fantasy", "unicorn"),
  item("merm", "fantasy", "mermaid"),
  item("knight", "fantasy", "knight"),
  item("phoen", "fantasy", "phoenix"),
  item("genie", "fantasy", "genie"),

  item("sun", "nature", "sun"),
  item("moon", "nature", "moon"),
  item("tree", "nature", "tree"),
  item("leaf", "nature", "leaf"),
  item("peak", "nature", "mountain"),
  item("wave", "nature", "wave"),
  item("flower", "nature", "flower"),
  item("cloud", "nature", "cloud"),
  item("rain", "nature", "rainbow"),
  item("cactus", "nature", "cactus"),

  item("pizza", "food", "pizza"),
  item("sushi", "food", "sushi"),
  item("coffee", "food", "coffee"),
  item("donut", "food", "donut"),
  item("apple", "food", "apple"),
  item("avo", "food", "avocado"),
  item("noodle", "food", "noodle"),
  item("cake", "food", "cake"),
  item("taco", "food", "taco"),
  item("lemon", "food", "lemon"),

  item("rocket", "objects", "rocket"),
  item("book", "objects", "book"),
  item("game", "objects", "game"),
  item("music", "objects", "music"),
  item("camera", "objects", "camera"),
  item("gift", "objects", "gift"),
  item("key", "objects", "key"),
  item("star", "objects", "star"),
  item("lamp", "objects", "lamp"),
  item("plane", "objects", "plane"),

  item("orb", "abstract", "orb"),
  item("spiral", "abstract", "spiral"),
  item("prism", "abstract", "prism"),
  item("grid", "abstract", "grid"),
  item("drop", "abstract", "drop"),
  item("bloom", "abstract", "bloom"),
  item("arc", "abstract", "arc"),
  item("cube", "abstract", "cube"),
  item("rings", "abstract", "rings"),
  item("gem", "abstract", "gem"),
];

const BY_ID = new Map(AVATAR_GALLERY.map((entry) => [entry.id, entry]));

export function avatarGalleryItem(id: string | null | undefined): AvatarGalleryItem | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}

export function galleryCategories(): { id: AvatarCategory; count: number }[] {
  return AVATAR_CATEGORIES.map((id) => ({
    id,
    count: AVATAR_GALLERY.filter((entry) => entry.category === id).length,
  }));
}

/** A deterministic gallery pick, used by "Surprise me". */
export function surpriseAvatar(seed = Math.random()): AvatarGalleryItem {
  const index = Math.floor(Math.abs(seed) * AVATAR_GALLERY.length) % AVATAR_GALLERY.length;
  return AVATAR_GALLERY[index];
}

/** All gallery ids, handy for validation and tests. */
export const AVATAR_GALLERY_IDS = AVATAR_GALLERY.map((entry) => entry.id) as readonly string[];
