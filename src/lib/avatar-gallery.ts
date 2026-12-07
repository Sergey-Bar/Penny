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

export interface AvatarPalette {
  bg: string;
  ink: string;
  accent: string;
}

export interface AvatarGalleryItem {
  id: string;
  category: AvatarCategory;
  labelKey: string;
  glyph: string;
  palette: AvatarPalette;
}

const P = (bg: string, ink: string, accent: string): AvatarPalette => ({ bg, ink, accent });

const PALETTES: AvatarPalette[] = [
  P("#ffe8d6", "#5b3a29", "#f08a4b"),
  P("#e3f2ff", "#173a5e", "#3f8cff"),
  P("#e8f8ee", "#214d38", "#2fae74"),
  P("#f5e8ff", "#43265e", "#9a62e0"),
  P("#fff2cc", "#5a4412", "#e0a90a"),
  P("#ffe6ef", "#5c2238", "#e0679b"),
  P("#e6f7f7", "#164848", "#12a3a3"),
  P("#eceff5", "#303b4d", "#637799"),
  P("#fde8e8", "#5b2323", "#e05a5a"),
  P("#e8ecff", "#28305e", "#5a6ae0"),
  P("#f1f8df", "#34471a", "#7cab2c"),
  P("#fff0e2", "#5e351c", "#d6763d"),
];

const item = (
  id: string,
  category: AvatarCategory,
  glyph: string,
  palette: number,
): AvatarGalleryItem => ({
  id,
  category,
  glyph,
  palette: PALETTES[palette % PALETTES.length],
  labelKey: `label_${id}`,
});

export const AVATAR_GALLERY: readonly AvatarGalleryItem[] = [
  item("fox", "animals", "fox", 0),
  item("bear", "animals", "bear", 11),
  item("cat", "animals", "cat", 4),
  item("owl", "animals", "owl", 3),
  item("frog", "animals", "frog", 2),
  item("panda", "animals", "panda", 7),
  item("bunny", "animals", "bunny", 5),
  item("peng", "animals", "penguin", 1),
  item("koala", "animals", "koala", 7),
  item("tiger", "animals", "tiger", 0),
  item("whale", "animals", "whale", 1),

  item("ada", "people", "person", 1),
  item("leo", "people", "person2", 11),
  item("maya", "people", "person3", 5),
  item("noam", "people", "person4", 2),
  item("tamar", "people", "person5", 3),
  item("dani", "people", "person", 8),
  item("yoni", "people", "person2", 9),
  item("roni", "people", "person3", 4),
  item("shira", "people", "person4", 5),
  item("ariel", "people", "person5", 0),
  item("michal", "people", "person", 3),

  item("dragon", "fantasy", "dragon", 2),
  item("robot", "fantasy", "robot", 1),
  item("ghost", "fantasy", "ghost", 9),
  item("alien", "fantasy", "alien", 2),
  item("wizard", "fantasy", "wizard", 3),
  item("uni", "fantasy", "unicorn", 5),
  item("merm", "fantasy", "mermaid", 6),
  item("knight", "fantasy", "knight", 7),
  item("phoen", "fantasy", "phoenix", 11),
  item("genie", "fantasy", "genie", 9),

  item("sun", "nature", "sun", 4),
  item("moon", "nature", "moon", 9),
  item("tree", "nature", "tree", 10),
  item("leaf", "nature", "leaf", 2),
  item("peak", "nature", "mountain", 7),
  item("wave", "nature", "wave", 1),
  item("flower", "nature", "flower", 5),
  item("cloud", "nature", "cloud", 6),
  item("rain", "nature", "rainbow", 3),
  item("cactus", "nature", "cactus", 10),

  item("pizza", "food", "pizza", 11),
  item("sushi", "food", "sushi", 5),
  item("coffee", "food", "coffee", 11),
  item("donut", "food", "donut", 5),
  item("apple", "food", "apple", 8),
  item("avo", "food", "avocado", 10),
  item("noodle", "food", "noodle", 4),
  item("cake", "food", "cake", 3),
  item("taco", "food", "taco", 4),
  item("lemon", "food", "lemon", 4),

  item("rocket", "objects", "rocket", 1),
  item("book", "objects", "book", 9),
  item("game", "objects", "game", 3),
  item("music", "objects", "music", 5),
  item("camera", "objects", "camera", 7),
  item("gift", "objects", "gift", 8),
  item("key", "objects", "key", 4),
  item("star", "objects", "star", 4),
  item("lamp", "objects", "lamp", 0),
  item("plane", "objects", "plane", 6),

  item("orb", "abstract", "orb", 1),
  item("spiral", "abstract", "spiral", 3),
  item("prism", "abstract", "prism", 2),
  item("grid", "abstract", "grid", 7),
  item("drop", "abstract", "drop", 6),
  item("bloom", "abstract", "bloom", 5),
  item("arc", "abstract", "arc", 8),
  item("cube", "abstract", "cube", 9),
  item("rings", "abstract", "rings", 10),
  item("gem", "abstract", "gem", 4),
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
