"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, CalendarCheck, ChevronRight, LayoutDashboard } from "lucide-react";

/** The name of a page behind Home, with the way back beside it. */
export function HomeBack({ view }: { view: "today" | "full" }) {
  const t = useTranslations("navGroups");
  return (
    <div className="flex items-center gap-3 text-xl font-semibold tracking-tight">
      <Link
        href="/"
        aria-label={t("groups.home")}
        title={t("groups.home")}
        className="press grid size-11 shrink-0 place-items-center rounded-full bg-card hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ArrowRight className="size-5 ltr:rotate-180" aria-hidden />
      </Link>
      <span aria-hidden>{t(`views.${view}`)}</span>
    </div>
  );
}

/** The foot of Home: what to do today, and the month with every chart. */
export function HomeLinks() {
  const t = useTranslations();
  const rows = [
    {
      href: "/?view=today",
      Icon: CalendarCheck,
      title: t("navGroups.views.today"),
      text: t("today.subtitle"),
    },
    {
      href: "/?view=full",
      Icon: LayoutDashboard,
      title: t("navGroups.views.full"),
      text: t("home.detailLink"),
    },
  ];
  return (
    <ul className="mt-4 rounded-3xl bg-card p-2">
      {rows.map(({ href, Icon, title, text }) => (
        <li key={href}>
          <Link
            href={href}
            className="flex min-h-16 items-center gap-3.5 rounded-2xl px-3 py-2.5 hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{title}</span>
              <span className="block text-footnote text-muted-foreground">{text}</span>
            </span>
            <ChevronRight
              className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
