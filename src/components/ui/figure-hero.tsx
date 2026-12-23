"use client";

import type { ReactNode } from "react";
import { useLocale } from "next-intl";
import { InfoTip } from "@/components/ui/info-tip";
import type { StatStripItem } from "@/components/ui/stat-strip";
import { CountUp } from "@/hooks/use-count-up";
import { shekels } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * The card that opens a page: one large centred figure, one sentence, and the few numbers that explain it.
 * `amount` is money in shekels and counts up; `value` is for anything else (a percent, a name).
 */
export function FigureHero({
  name,
  label,
  amount,
  value,
  sentence,
  stats = [],
  top,
  children,
  className,
}: {
  /** What a screen reader calls the card. */
  name: string;
  label: ReactNode;
  amount?: number;
  value?: ReactNode;
  sentence?: ReactNode;
  stats?: StatStripItem[];
  /** Above the figure: a month or period picker. */
  top?: ReactNode;
  /** Between the sentence and the numbers: a bar, a small chart, a link. */
  children?: ReactNode;
  className?: string;
}) {
  const locale = useLocale();
  return (
    <section aria-label={name} className={cn("home-hero", className)}>
      {top && <div className="mb-5 flex flex-wrap items-center justify-center gap-2">{top}</div>}
      <p className={cn("text-footnote font-medium text-muted-foreground", !top && "mt-4")}>
        {label}
      </p>
      {(amount !== undefined || value != null) && (
        <p
          data-figure
          data-money={amount === undefined ? undefined : true}
          className="mt-2 leading-none font-semibold tracking-tight tabular-nums"
        >
          <bdi>
            {amount === undefined ? (
              value
            ) : (
              <CountUp value={amount}>{(n) => shekels(Math.round(n), locale)}</CountUp>
            )}
          </bdi>
        </p>
      )}
      {sentence && (
        <p className="mx-auto mt-3 max-w-xl text-footnote text-pretty text-muted-foreground">
          {sentence}
        </p>
      )}
      {children}
      {stats.length > 0 && (
        <dl className="mt-6 flex flex-wrap justify-center gap-x-10 gap-y-4 pb-1">
          {stats.map((s) => {
            const tip = s.info ?? s.title;
            return (
              <div key={s.key} className="min-w-0">
                <dt className="flex items-center justify-center gap-1.5 text-footnote text-muted-foreground">
                  {s.dot && (
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: s.dot }}
                    />
                  )}
                  {s.label}
                  {tip && <InfoTip text={tip} contentClassName={s.infoClassName} />}
                </dt>
                <dd
                  className={cn(
                    "mt-0.5 text-lg font-semibold tabular-nums",
                    s.tone === "positive" && "text-status-on-track",
                    s.tone === "negative" && "text-expense",
                  )}
                >
                  {s.value}
                </dd>
                {s.hint != null && <dd className="text-caption text-muted-foreground">{s.hint}</dd>}
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}
