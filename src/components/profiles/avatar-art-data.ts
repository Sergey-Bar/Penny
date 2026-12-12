import { ABSTRACT_GLYPHS } from "./avatar-art-data-abstract";
import { ACCENT, INK, LINE, circle, g, path, type AvatarArtNode } from "./avatar-art-data-base";
import { ANIMALS_GLYPHS } from "./avatar-art-data-animals";
import { FANTASY_GLYPHS } from "./avatar-art-data-fantasy";
import { FOOD_GLYPHS } from "./avatar-art-data-food";
import { NATURE_GLYPHS } from "./avatar-art-data-nature";
import { OBJECTS_GLYPHS } from "./avatar-art-data-objects";
import { PEOPLE_GLYPHS } from "./avatar-art-data-people";

export const AVATAR_GLYPHS: Record<string, AvatarArtNode> = {
  ...ANIMALS_GLYPHS,
  ...PEOPLE_GLYPHS,
  ...FANTASY_GLYPHS,
  ...NATURE_GLYPHS,
  ...FOOD_GLYPHS,
  ...OBJECTS_GLYPHS,
  ...ABSTRACT_GLYPHS,
};

export const AVATAR_GLYPH_FALLBACK: AvatarArtNode = g([
  circle({
    cx: "32",
    cy: "32",
    r: "18",
    fill: ACCENT,
    opacity: "0.5",
    stroke: INK,
    strokeWidth: "2",
  }),
  path({ d: "M21 32c4-8 18-8 22 0M32 14v36", ...LINE, opacity: "0.5" }),
]);
