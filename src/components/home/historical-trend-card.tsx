"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CardShell } from "./card-shell";
import { formatCurrency } from "@/lib/formatters";
import type { HomeHistoricalTrendPoint } from "@/lib/types";

interface Props {
  data: HomeHistoricalTrendPoint[];
}

export function HistoricalTrendCard({ data }: Props) {
  const t = useTranslations("home");
  const locale = useLocale();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hasData = data.some((d) => d.total > 0);

  if (!hasData) {
    return (
      <CardShell label={t("last8Months")}>
        <div className="flex flex-1 items-center justify-center py-6 text-sm text-muted-foreground">
          {t("notEnoughHistory")}
        </div>
      </CardShell>
    );
  }

  const max = Math.max(...data.map((d) => d.total));
  const active = hoverIdx != null ? data[hoverIdx] : data[data.length - 1];

  return (
    <CardShell label={t("last8Months")}>
      <div className="flex flex-1 flex-col justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-2xl tabular-nums">
              {formatCurrency(active.total)}
            </span>
            <span className="text-xs text-muted-foreground">
              {monthName(active.month, locale)}
              {active.isCurrent ? ` ${t("soFar")}` : ""}
            </span>
          </div>
        </div>

        <BarChart
          data={data}
          max={max}
          hoverIdx={hoverIdx}
          onHover={setHoverIdx}
          label={t("last8Months")}
        />
      </div>
    </CardShell>
  );
}

function BarChart({
  data,
  max,
  hoverIdx,
  onHover,
  label,
}: {
  data: HomeHistoricalTrendPoint[];
  max: number;
  hoverIdx: number | null;
  onHover: (i: number | null) => void;
  label: string;
}) {
  const labelLocale = useLocale();
  const width = 100;
  const height = 36;
  const barWidth = width / data.length;
  const innerBarWidth = barWidth * 0.6;
  const barGap = (barWidth - innerBarWidth) / 2;

  return (
    <div className="flex flex-col gap-2" onMouseLeave={() => onHover(null)}>
      {/* A group, not one image: each bar is its own labelled, focusable value (keyboard, tap, screen reader). */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-24 w-full"
        role="group"
        aria-label={label}
      >
        {data.map((d, i) => {
          const h = max > 0 ? (d.total / max) * (height - 2) : 0;
          const x = i * barWidth + barGap;
          const y = height - h;
          const isHovered = hoverIdx === i;
          const opacity = hoverIdx == null ? (d.isCurrent ? 1 : 0.55) : isHovered ? 1 : 0.3;
          return (
            <rect
              key={d.month}
              x={x}
              y={y}
              width={innerBarWidth}
              height={Math.max(h, 0.5)}
              fill="currentColor"
              opacity={opacity}
              rx={0.6}
              className="cursor-pointer text-chart-1 transition-opacity focus-visible:outline-2 focus-visible:outline-ring"
              role="img"
              aria-label={`${monthName(d.month, labelLocale)} ${formatCurrency(d.total)}`}
              tabIndex={0}
              onMouseEnter={() => onHover(i)}
              onFocus={() => onHover(i)}
              onBlur={() => onHover(null)}
              onClick={() => onHover(i)}
            />
          );
        })}
      </svg>
      {/* The SVG ignores dir, so the labels run left to right with it. */}
      <div
        dir="ltr"
        className="flex justify-between text-xs text-muted-foreground tabular-nums"
        aria-hidden
      >
        {data.map((d) => (
          <span key={d.month} className={d.isCurrent ? "font-medium text-foreground" : ""}>
            {monthName(d.month, labelLocale)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** "2026-04" as a short month name in the reader's language (the API label is English). */
function monthName(month: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "short" }).format(
    new Date(`${month}-01T12:00:00`),
  );
}
