import type { ComponentType, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Rarely used tools as one quiet list: each is a row that says what it is and opens in place. */
export function FoldList({
  children,
  as: Tag = "div",
  inset = false,
}: {
  children: ReactNode;
  as?: "div" | "ul";
  /** Inside a settings card: no surface of its own, just rows edge to edge. */
  inset?: boolean;
}) {
  return (
    <Tag
      className={cn(
        "divide-y divide-border/60 overflow-hidden",
        inset ? "-mx-5 border-t border-border sm:-mx-6" : "rounded-3xl bg-card",
      )}
    >
      {children}
    </Tag>
  );
}

export function Fold({
  title,
  hint,
  Icon,
  id,
  defaultOpen,
  badge,
  children,
}: {
  title: string;
  hint?: string;
  Icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  id?: string;
  defaultOpen?: boolean;
  /** Shown beside the title, e.g. a <BetaBadge>. */
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details id={id} open={defaultOpen} className="group/fold scroll-mt-20">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-3.5 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-6 [&::-webkit-details-marker]:hidden">
        {Icon && (
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
            <Icon className="size-5" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-strong">{title}</h2>
            {badge}
          </span>
          {hint && (
            <span className="mt-0.5 block text-footnote text-pretty text-muted-foreground">
              {hint}
            </span>
          )}
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/fold:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      <div className="space-y-4 px-5 pt-2 pb-6 sm:px-6">{children}</div>
    </details>
  );
}
