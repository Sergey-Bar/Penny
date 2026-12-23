import type { ReactNode } from "react";
import { ProviderBadge } from "@/components/setup/provider-badge";
import { cn } from "@/lib/utils";

/** One connected source: its mark, its name, one status line. The row opens it, or a menu does. */
export function SourceRow({
  name,
  color,
  domain,
  status,
  tone = "ok",
  badge,
  onOpen,
  openLabel,
  trailing,
  children,
}: {
  name: string;
  color: string;
  domain?: string;
  status: ReactNode;
  tone?: "ok" | "warn" | "error";
  badge?: ReactNode;
  onOpen?: () => void;
  openLabel?: string;
  trailing?: ReactNode;
  /** A step this source is waiting for, e.g. the SMS code. */
  children?: ReactNode;
}) {
  const body = (
    <>
      <ProviderBadge color={color} name={name} domain={domain} size={44} radius={22} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-strong">{name}</span>
          {badge}
        </span>
        <span className="mt-0.5 flex items-center gap-2 text-footnote text-muted-foreground">
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              tone === "ok"
                ? "bg-status-on-track"
                : tone === "warn"
                  ? "bg-[var(--status-heads-up)]"
                  : "bg-destructive",
            )}
            aria-hidden
          />
          <span className="min-w-0">{status}</span>
        </span>
      </span>
    </>
  );
  return (
    <li>
      <div className="flex items-center gap-2">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={openLabel}
            className="-mx-3 flex min-h-16 min-w-0 flex-1 items-center gap-4 rounded-2xl px-3 py-3 text-start transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {body}
            {trailing}
          </button>
        ) : (
          <>
            <div className="flex min-h-16 min-w-0 flex-1 items-center gap-4 py-3">{body}</div>
            {trailing}
          </>
        )}
      </div>
      {children && <div className="space-y-2 ps-15 pb-4">{children}</div>}
    </li>
  );
}
