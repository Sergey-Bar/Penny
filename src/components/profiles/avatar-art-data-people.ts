import { ACCENT, INK, LINE, circle, g, path, type AvatarArtNode } from "./avatar-art-data-base";

const person = (hair: string) =>
  g([
    circle({ cx: "32", cy: "41", r: "19", fill: "white", fillOpacity: "0.35" }),
    path({ d: "M13 58c2-9 9-14 19-14s17 5 19 14z", fill: ACCENT, opacity: "0.78" }),
    circle({
      cx: "32",
      cy: "31",
      r: "12",
      fill: ACCENT,
      opacity: "0.35",
      stroke: INK,
      strokeWidth: "1.6",
    }),
    path({ d: hair, fill: INK, opacity: "0.85" }),
    circle({ cx: "28", cy: "32", r: "1.6", fill: INK }),
    circle({ cx: "36", cy: "32", r: "1.6", fill: INK }),
    path({ d: "M29 38c2 1.5 4 1.5 6 0", ...LINE, strokeWidth: "1.9" }),
  ]);

export const PEOPLE_GLYPHS: Record<string, AvatarArtNode> = {
  person: person("M17 29c0-11 7-17 15-17s15 6 15 17c-3-6-8-9-15-9s-12 3-15 9z"),
  person2: person("M18 32c-2-13 5-20 14-20s16 7 14 20c-2-6-5-10-8-12l-6 6-6-6c-3 2-6 6-8 12z"),
  person3: person("M17 30c0-12 7-18 15-18s15 6 15 18c-4-4-9-6-15-6s-11 2-15 6z"),
  person4: person("M18 28c1-10 6-15 14-15s13 5 14 15c-2-3-5-5-8-5H26c-3 0-6 2-8 5z"),
  person5: person("M17 31c0-13 7-19 15-19s15 6 15 19c-2-4-4-6-6-7l-9 7-9-7c-2 1-4 3-6 7z"),
};
