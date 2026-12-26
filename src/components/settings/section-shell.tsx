import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionShellProps {
  title: string;
  description?: string;
  /** Marks the section at a glance, the way a bank app tags each account screen. */
  icon?: ReactNode;
  /** Shown after the title, e.g. a <BetaBadge>. */
  badge?: ReactNode;
  children: ReactNode;
}

export function SectionShell({ title, description, icon, badge, children }: SectionShellProps) {
  return (
    // One surface per screen: the title, then each group of settings as a section divided by a hairline.
    <div className="rounded-3xl bg-card">
      {/* The page header already shows the title; here it stays for screen readers. */}
      <header className="flex items-center gap-3 px-5 pt-5 sm:px-6">
        {icon && (
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-accent-c [&_svg]:size-5"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="sr-only">{title}</h2>
          {badge}
          {description && (
            <p className="text-footnote leading-5 text-pretty text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </header>
      <div className="space-y-6 px-5 py-6 sm:px-6 [&>section+section]:border-t [&>section+section]:border-border [&>section+section]:pt-6">
        {children}
      </div>
    </div>
  );
}

interface SettingCardProps {
  title?: string;
  description?: string;
  /** Shown at the end of the title line, e.g. a <StatusChip>. */
  aside?: ReactNode;
  id?: string;
  /** Its own card, for a screen that is not inside a <SectionShell>. */
  card?: boolean;
  children: ReactNode;
}

export function SettingCard({ title, description, aside, id, card, children }: SettingCardProps) {
  return (
    // A section of the screen's card: its title and a one-line explanation in plain view, then the controls.
    <section id={id} className={cn("scroll-mt-20", card && "rounded-3xl bg-card p-5 sm:p-6")}>
      {(title || description || aside) && (
        <div className="mb-3 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {title && <h3 className="text-base font-semibold">{title}</h3>}
            {description && (
              <p className="mt-0.5 text-footnote leading-5 text-pretty text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {aside && <span className="shrink-0">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** iOS row: label + short hint at the start, the control at the end. Rows in one card get hairlines from <SettingList>. */
export function SettingRow({
  label,
  hint,
  icon,
  htmlFor,
  labelId,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  htmlFor?: string;
  labelId?: string;
  children?: ReactNode;
}) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-3">
        {icon && (
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-foreground/70 [&_svg]:size-4"
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <Label htmlFor={htmlFor} id={labelId} className="block text-[0.9375rem] font-medium">
            {label}
          </Label>
          {hint && (
            <span className="mt-0.5 block text-footnote leading-5 text-muted-foreground">
              {hint}
            </span>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

export function SettingList({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-border/70">{children}</div>;
}

/** On/off status next to a section title: green dot when on, muted when off. */
/** A feature that works but may still break: bank sync depends on each bank's site. */
export function BetaBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-[color-mix(in_oklch,var(--status-heads-up)_16%,transparent)] px-2 py-0.5 text-xs font-semibold tracking-normal text-[var(--status-heads-up)] ring-1 ring-inset ring-[color-mix(in_oklch,var(--status-heads-up)_30%,transparent)]">
      {label}
    </span>
  );
}

export function StatusChip({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${on ? "bg-[color-mix(in_oklch,var(--status-on-track)_14%,transparent)] text-status-on-track" : "bg-muted text-muted-foreground"}`}
    >
      <span
        className={`size-1.5 rounded-full ${on ? "bg-status-on-track" : "bg-muted-foreground/60"}`}
        aria-hidden
      />
      {label}
    </span>
  );
}
