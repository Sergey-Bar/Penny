type AvatarArtValue = string | number;

export type AvatarArtNode = {
  tag: "g" | "path" | "circle" | "ellipse" | "rect";
  props?: Record<string, AvatarArtValue>;
  children?: AvatarArtNode[];
};

export const INK = "@ink";
export const ACCENT = "@accent";

export const LINE = {
  fill: "none",
  stroke: INK,
  strokeWidth: 2.4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export const SOFT = { fill: ACCENT, opacity: 0.36 };

const shape =
  (tag: AvatarArtNode["tag"]) =>
  (props: Record<string, AvatarArtValue>): AvatarArtNode => ({ tag, props });

export const path = shape("path");
export const circle = shape("circle");
export const ellipse = shape("ellipse");
export const rect = shape("rect");

export const g = (
  children: AvatarArtNode[],
  props?: Record<string, AvatarArtValue>,
): AvatarArtNode => ({ tag: "g", props, children });
