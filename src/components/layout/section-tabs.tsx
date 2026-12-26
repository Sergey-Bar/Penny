"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { areaOf } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** The overview is one page with two views; each is a tab of its own beside the area's other pages. */
const OVERVIEW_VIEWS = [
  { href: "/overview?tab=period", key: "summary", tab: "period" },
  { href: "/overview?tab=ahead", key: "ahead", tab: "ahead" },
] as const;

/** Where the active tab was on the page before, so its pill can slide from there. */
let previous: { group: string; left: number; width: number } | null = null;

/** Centres the active tab and slides its pill over from the last one of the same area. */
function settle(link: HTMLAnchorElement | null, group: string) {
  if (!link) return;
  link.scrollIntoView({ block: "nearest", inline: "center" });
  const { left, width } = link.getBoundingClientRect();
  const from = previous;
  previous = { group, left, width };
  if (from?.group !== group || (from.left === left && from.width === width)) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  link.querySelector("[data-pill]")?.animate?.(
    [
      {
        transform: `translateX(${from.left - left}px)`,
        width: `${from.width}px`,
        left: 0,
        right: "auto",
      },
      { transform: "none", width: `${width}px`, left: 0, right: "auto" },
    ],
    { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
  );
}

/** The pages of the area you are in. The side menu lists only the areas, so this is the way between their pages. */
export function SectionTabs() {
  const t = useTranslations("sections");
  const tNavGroups = useTranslations("navGroups");
  const pathname = usePathname();
  const tab = useSearchParams().get("tab") ?? "period";
  // The tab reacts to the press itself, not to the page that arrives later. Forgotten once the address changes.
  const here = `${pathname}?${tab}`;
  const [pressed, setPressed] = useState<{ from: string; href: string } | null>(null);
  const target = pressed?.from === here ? pressed.href : null;
  // Home switches its views in the header instead.
  const area = areaOf(pathname);
  const group = area && area.group.items.length > 1 ? area.group : undefined;
  // Stable per page, so the pill moves on a change of tab and not on every render.
  const settleActive = useCallback(
    (el: HTMLAnchorElement | null) => settle(el, areaOf(pathname)?.group.key ?? ""),
    [pathname],
  );
  if (!group) return null;
  // A quieter page of the area joins its tabs while it is open, so the way back is always in the same place.
  const pages = group.items.some((item) => item.href === area.page.href)
    ? group.items
    : [...group.items, area.page];
  const links = pages.flatMap((item) =>
    item.href.startsWith("/overview")
      ? OVERVIEW_VIEWS.map((v) => ({
          href: v.href as string,
          label: t(v.key),
          active: item.href === area.page.href && tab === v.tab,
        }))
      : [
          {
            href: item.href as string,
            label: tNavGroups(`pages.${item.key}`),
            active: item.href === area.page.href,
          },
        ],
  );
  return (
    <nav
      aria-label={tNavGroups(`groups.${group.key}`)}
      className="mx-auto max-w-5xl px-4 pb-3 md:px-6 lg:px-8"
    >
      <div className="glass-bar flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {links
          .map((x) => (target ? { ...x, active: x.href === target } : x))
          .map((x) => (
            <Link
              key={x.href}
              href={x.href}
              onNavigate={() => setPressed({ from: here, href: x.href })}
              ref={x.active ? settleActive : undefined}
              aria-current={x.active ? "page" : undefined}
              className={cn(
                "press relative isolate min-h-11 shrink-0 content-center rounded-full px-4 text-sm font-medium md:px-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:min-h-9",
                x.active
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {x.active && (
                <span
                  data-pill
                  aria-hidden
                  className="glass-thumb absolute inset-0 -z-10 rounded-full bg-hover"
                />
              )}
              {x.label}
            </Link>
          ))}
      </div>
    </nav>
  );
}
