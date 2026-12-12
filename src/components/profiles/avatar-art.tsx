"use client";

import { createElement, type SVGProps } from "react";
import { avatarGalleryItem, type AvatarPalette } from "@/lib/avatar-gallery";
import { cn } from "@/lib/utils";
import { AVATAR_GLYPH_FALLBACK, AVATAR_GLYPHS } from "./avatar-art-data";
import { ACCENT, INK, type AvatarArtNode } from "./avatar-art-data-base";

function Glyph({ node, palette }: { node: AvatarArtNode; palette: AvatarPalette }) {
  const props: Record<string, string | number> = {};
  if (node.props) {
    for (const [name, value] of Object.entries(node.props)) {
      props[name] = value === INK ? palette.ink : value === ACCENT ? palette.accent : value;
    }
  }
  const children = node.children?.map((child, index) => (
    <Glyph key={index} node={child} palette={palette} />
  ));
  return createElement(node.tag, props as SVGProps<SVGElement>, children);
}

/** One gallery tile: a soft background, a little light, and the drawing. */
export function AvatarArt({
  id,
  size = 64,
  color,
  decorative = true,
  className,
}: {
  id: string;
  size?: number;
  color?: string | null;
  decorative?: boolean;
  className?: string;
}) {
  const item = avatarGalleryItem(id);
  if (!item) return null;
  const palette = color ? { ...item.palette, accent: color } : item.palette;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={decorative ? "presentation" : "img"}
      aria-hidden={decorative || undefined}
      focusable="false"
      data-avatar-id={item.id}
      className={cn("shrink-0", className)}
    >
      <rect width="64" height="64" rx="19" fill={palette.bg} />
      <circle cx="17" cy="13" r="24" fill="white" opacity="0.34" />
      <circle cx="55" cy="55" r="20" fill={palette.ink} opacity="0.05" />
      <Glyph node={AVATAR_GLYPHS[item.glyph] ?? AVATAR_GLYPH_FALLBACK} palette={palette} />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="18"
        fill="none"
        stroke={palette.ink}
        strokeOpacity="0.1"
        strokeWidth="2"
      />
    </svg>
  );
}
