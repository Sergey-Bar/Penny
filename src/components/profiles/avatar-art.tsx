import { avatarGalleryItem } from "@/lib/avatar-gallery";
import { cn } from "@/lib/utils";
import { AVATAR_DRAWINGS, type Shape } from "./avatar-drawings";

function Draw({ shape }: { shape: Shape }) {
  if ("c" in shape) {
    const [cx, cy, r] = shape.at;
    return <circle cx={cx} cy={cy} r={r} fill={shape.c} />;
  }
  if ("e" in shape) {
    const [cx, cy, rx, ry, turn = 0] = shape.at;
    return (
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill={shape.e}
        transform={turn ? `rotate(${turn} ${cx} ${cy})` : undefined}
      />
    );
  }
  if ("r" in shape) {
    const [x, y, w, h, round = 0, turn = 0] = shape.at;
    return (
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={round}
        fill={shape.r}
        transform={turn ? `rotate(${turn} ${x + w / 2} ${y + h / 2})` : undefined}
      />
    );
  }
  if ("p" in shape) return <path d={shape.d} fill={shape.p} />;
  if ("l" in shape)
    return (
      <path
        d={shape.d}
        fill="none"
        stroke={shape.l}
        strokeWidth={shape.w}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  const half = shape.both.map((s, i) => <Draw key={i} shape={s} />);
  return (
    <>
      {half}
      <g transform="translate(64 0) scale(-1 1)">{half}</g>
    </>
  );
}

/** One gallery tile: a full colour and a large drawing. The caller rounds and names it. */
export function AvatarArt({ id, className }: { id: string; className?: string }) {
  const item = avatarGalleryItem(id);
  const art = item && AVATAR_DRAWINGS[item.id];
  if (!art) return null;
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden
      focusable="false"
      data-avatar-id={item.id}
      className={cn("shrink-0", className)}
    >
      <rect width="64" height="64" fill={art.bg} />
      {art.shapes.map((shape, i) => (
        <Draw key={i} shape={shape} />
      ))}
    </svg>
  );
}
