"use client";

import Link from "next/link";
import { ArrowUpLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { translateCategoryName } from "@/lib/i18n-data";
import { shekels } from "@/lib/money";

/** A dashboard tile: title row with an open link, body below. */
export function Tile({
  title,
  href,
  children,
  className = "",
}: {
  title: string;
  href?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("board");
  return (
    <section
      aria-label={title}
      className={`@container flex min-w-0 flex-col rounded-[26px] border border-border bg-card p-5 sm:p-6 ${className}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-headline font-semibold">{title}</h2>
        {href && (
          <Link
            href={href}
            aria-label={t("open", { title })}
            className="tap-target grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ArrowUpLeft className="size-4 ltr:-scale-x-100" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function Delta({ value, suffix }: { value: number; suffix: string }) {
  const up = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${up ? "bg-status-on-track/15 text-status-on-track" : "bg-expense/15 text-expense"}`}
    >
      <bdi>
        {up ? "+" : "−"}
        {Math.abs(value).toFixed(1)}%
      </bdi>
      <span className="sr-only">{suffix}</span>
    </span>
  );
}

export function useCategoryName() {
  const tCat = useTranslations("categoriesSeeded");
  return (name: string) => translateCategoryName(name, tCat);
}

export function useMoney() {
  const locale = useLocale();
  return (n: number) => shekels(Math.round(n), locale);
}
