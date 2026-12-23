"use client";

import { cn } from "@/lib/utils";

/** One choice from a few: a grey track with a raised thumb. Arrow keys move between options, as in a radio group.
 *  variant="pill": text pills, the chosen one filled. The filled pill belongs to the area tabs, so use it sparingly. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
  variant = "track",
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  variant?: "pill" | "track";
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      tabIndex={0}
      // The track wraps when it runs out of room: three long English labels cannot share a 320px row,
      // and keeping them on one line pushed the whole settings page sideways.
      className={cn(
        "inline-flex flex-wrap gap-1",
        variant === "track" &&
          "max-w-full gap-x-0 gap-y-0.5 rounded-3xl bg-[var(--segmented)] p-0.5",
        className,
      )}
      onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        // In RTL the visual order is mirrored, so left/right swap.
        const dir =
          getComputedStyle(e.currentTarget).direction === "rtl" &&
          e.key.startsWith("Arrow") &&
          (e.key === "ArrowLeft" || e.key === "ArrowRight")
            ? -step
            : step;
        const next = options[(index + dir + options.length) % options.length];
        onChange(next.value);
        (
          e.currentTarget.querySelector(`[data-value="${next.value}"]`) as HTMLElement | null
        )?.focus();
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            data-value={o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-11 rounded-full px-3.5 text-sm font-medium tabular-nums transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              variant === "track"
                ? cn(
                    "min-h-10 flex-1 whitespace-nowrap px-3 text-footnote md:min-h-8",
                    selected
                      ? "glass-thumb bg-[var(--segmented-thumb)] font-semibold text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )
                : selected
                  ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
