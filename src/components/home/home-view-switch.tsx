"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Focus, LayoutDashboard, Sparkles } from "lucide-react";
import { rememberHomeView, type HomeView } from "@/lib/home-view";

/**
 * Focus or Detailed, in Home's header row on a phone, where no message can cover it (wide screens have the same switch at the top of the sidebar).
 * The choice is remembered, so Home opens on it next time.
 */
export function HomeViewSwitch({ current }: { current: HomeView }) {
  const t = useTranslations("navGroups");
  const views = [
    { view: "today" as const, href: "/?view=today", label: t("views.today"), Icon: Sparkles },
    { view: "focus" as const, href: "/?view=focus", label: t("views.focus"), Icon: Focus },
    { view: "full" as const, href: "/?view=full", label: t("views.full"), Icon: LayoutDashboard },
  ];
  return (
    <div
      role="group"
      aria-label={t("groups.home")}
      className="ms-auto grid w-full max-w-72 grid-cols-3 gap-1 rounded-full bg-[var(--segmented)] p-1 md:hidden"
    >
      {views.map(({ view, href, label, Icon }) => (
        <Link
          key={view}
          href={href}
          onClick={() => rememberHomeView(view)}
          aria-current={view === current ? "page" : undefined}
          className={`press flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring ${view === current ? "bg-[var(--segmented-thumb)] text-foreground shadow-sm" : "text-muted-foreground"}`}
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{label}</span>
        </Link>
      ))}
    </div>
  );
}
