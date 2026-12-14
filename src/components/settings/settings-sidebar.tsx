"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  SlidersHorizontal,
  Palette,
  Cable,
  Send,
  Sparkles,
  Layers,
  ListFilter,
  Users,
  HeartHandshake,
  Lock,
  Accessibility,
  Bell,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  LifeBuoy,
  Tag,
  Store,
  Coins,
  Languages,
  ScrollText,
  MonitorSmartphone,
  Globe2,
  Brain,
  Database,
  Search,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { listIntegrations } from "@/lib/api";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  labelKey: string;
  Icon: React.ComponentType<{ className?: string }>;
  match: (p: string) => boolean;
}

interface NavGroup {
  titleKey: string;
  items: NavItem[];
}

export const SETTINGS_GROUPS: NavGroup[] = [
  // Six groups, at most five rows each: the same shape on desktop, mobile and search.
  {
    titleKey: "groupGeneral",
    items: [
      {
        href: "/settings/general",
        labelKey: "general",
        Icon: SlidersHorizontal,
        match: (p) => p.startsWith("/settings/general"),
      },
      {
        href: "/settings/appearance",
        labelKey: "appearance",
        Icon: Palette,
        match: (p) => p.startsWith("/settings/appearance"),
      },
      {
        href: "/settings/language",
        labelKey: "language",
        Icon: Languages,
        match: (p) => p.startsWith("/settings/language"),
      },
      {
        href: "/settings/accessibility",
        labelKey: "a11y.nav",
        Icon: Accessibility,
        match: (p) => p.startsWith("/settings/accessibility"),
      },
      {
        href: "/settings/privacy",
        labelKey: "privacy",
        Icon: Lock,
        match: (p) => p.startsWith("/settings/privacy"),
      },
    ],
  },
  {
    titleKey: "groupMoney",
    items: [
      {
        href: "/settings/currencies",
        labelKey: "currencies",
        Icon: Coins,
        match: (p) => p.startsWith("/settings/currencies"),
      },
      {
        href: "/settings/categories",
        labelKey: "categories",
        Icon: Layers,
        match: (p) => p.startsWith("/settings/categories"),
      },
      {
        href: "/settings/tags",
        labelKey: "tags",
        Icon: Tag,
        match: (p) => p.startsWith("/settings/tags"),
      },
      {
        href: "/settings/payees",
        labelKey: "payees",
        Icon: Store,
        match: (p) => p.startsWith("/settings/payees"),
      },
      {
        href: "/settings/account-groups",
        labelKey: "accountGroups",
        Icon: Layers,
        match: (p) => p.startsWith("/settings/account-groups"),
      },
    ],
  },
  {
    titleKey: "groupConnections",
    items: [
      {
        href: "/settings/connections",
        labelKey: "connections",
        Icon: Cable,
        match: (p) => p.startsWith("/settings/connections"),
      },
      {
        href: "/settings/rules",
        labelKey: "rules",
        Icon: ListFilter,
        match: (p) => p.startsWith("/settings/rules"),
      },
      {
        href: "/settings/sync-logs",
        labelKey: "syncLogs",
        Icon: ScrollText,
        match: (p) => p.startsWith("/settings/sync-logs"),
      },
      {
        href: "/settings/notifications",
        labelKey: "notifications",
        Icon: Bell,
        match: (p) => p.startsWith("/settings/notifications"),
      },
      {
        href: "/settings/legacy",
        labelKey: "legacy.nav",
        Icon: HeartHandshake,
        match: (p) => p.startsWith("/settings/legacy"),
      },
    ],
  },
  {
    titleKey: "groupAi",
    items: [
      {
        href: "/settings/ai",
        labelKey: "ai",
        Icon: Sparkles,
        match: (p) => p.startsWith("/settings/ai"),
      },
      {
        href: "/settings/pip",
        labelKey: "pip",
        Icon: Brain,
        match: (p) => p.startsWith("/settings/pip"),
      },
      {
        href: "/settings/telegram",
        labelKey: "telegram",
        Icon: Send,
        match: (p) => p.startsWith("/settings/telegram"),
      },
    ],
  },
  {
    titleKey: "groupAccess",
    items: [
      {
        href: "/settings/household",
        labelKey: "household",
        Icon: Users,
        match: (p) => p.startsWith("/settings/household"),
      },
      {
        href: "/settings/devices",
        labelKey: "devices",
        Icon: MonitorSmartphone,
        match: (p) => p.startsWith("/settings/devices"),
      },
      {
        href: "/settings/remote",
        labelKey: "remote",
        Icon: Globe2,
        match: (p) => p.startsWith("/settings/remote"),
      },
    ],
  },
  {
    titleKey: "groupData",
    items: [
      {
        href: "/settings/data",
        labelKey: "data",
        Icon: Database,
        match: (p) => p.startsWith("/settings/data"),
      },
      {
        href: "/settings/releases",
        labelKey: "releases",
        Icon: ScrollText,
        match: (p) => p.startsWith("/settings/releases"),
      },
    ],
  },
];

/** Help closes the menu, under a line of its own. */
export const SETTINGS_HELP: NavItem = {
  href: "/help",
  labelKey: "navGroups.pages.help",
  Icon: LifeBuoy,
  match: (p) => p.startsWith("/help"),
};

/**
 * The settings frame, inside the normal app layout (the app's side menu stays): /settings is the full list of sections,
 * and every section page has the list as a card beside it on wide screens and a "Back to settings" link on narrow ones.
 */
export function SettingsFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations("settings.sidebar");
  const isIndex = pathname === "/settings";
  const [collapsed, setCollapsed] = useState(false);
  const toggle = () => setCollapsed((c) => !c);
  return (
    <div
      className={cn(
        "mx-auto flex w-full items-start gap-6 px-4 pb-8 pt-3 md:px-8",
        isIndex ? "max-w-[720px]" : "max-w-6xl",
      )}
    >
      {!isIndex && (
        <nav
          aria-label={t("title")}
          className={cn(
            "sticky top-20 hidden max-h-[calc(100vh-6rem)] shrink-0 overflow-y-auto rounded-2xl border border-border bg-card p-2 shadow-sm transition-[width] duration-300 ease-[var(--ease-soft)] motion-reduce:transition-none lg:block",
            collapsed ? "w-16" : "w-60",
          )}
        >
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            title={collapsed ? t("expand") : t("collapse")}
            className="mb-2 flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-footnote text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4 shrink-0 rtl:rotate-180" aria-hidden />
            ) : (
              <PanelLeftClose className="size-4 shrink-0 rtl:rotate-180" aria-hidden />
            )}
            <span className={cn(collapsed && "sr-only")}>
              {collapsed ? t("expand") : t("collapse")}
            </span>
          </button>
          <SettingsNavList compact={collapsed} />
        </nav>
      )}
      <div className="min-w-0 max-w-[760px] flex-1">
        {!isIndex && (
          <Link
            href="/settings"
            className="mb-3 inline-flex min-h-10 items-center gap-1 rounded-lg pe-2 text-footnote font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
          >
            <ChevronRight className="size-4 ltr:rotate-180" aria-hidden />
            {t("backToSettings")}
          </Link>
        )}
        <div key={pathname} className="page-in">
          {children}
        </div>
      </div>
    </div>
  );
}

function useItemLabel() {
  const tSidebar = useTranslations("settings.sidebar");
  const tRoot = useTranslations();
  return (item: NavItem) =>
    item.labelKey.includes(".") ? tRoot(item.labelKey) : tSidebar(item.labelKey);
}

function useNeedsConnection(): boolean {
  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: listIntegrations,
    staleTime: 60_000,
  });
  return integrations.isSuccess && integrations.data.length === 0;
}

function matches(item: NavItem, label: string, query: string): boolean {
  if (!query) return true;
  const needle = query.toLocaleLowerCase();
  return (
    label.toLocaleLowerCase().includes(needle) ||
    item.href.toLocaleLowerCase().includes(needle) ||
    item.labelKey.toLocaleLowerCase().includes(needle)
  );
}

/** The menu card beside a section page: six titled groups, then Help under a line. */
function SettingsNavList({ compact }: { compact: boolean }) {
  const pathname = usePathname();
  const tSidebar = useTranslations("settings.sidebar");
  const label = useItemLabel();
  const needsConnection = useNeedsConnection();
  const [query, setQuery] = useState("");
  const visibleGroups = SETTINGS_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => matches(item, label(item), query)),
  })).filter((group) => group.items.length > 0);
  const helpVisible = matches(SETTINGS_HELP, label(SETTINGS_HELP), query);

  const row = (item: NavItem) => {
    const active = item.match(pathname);
    const text = label(item);
    const needsAttention = item.href === "/settings/connections" && needsConnection;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          title={compact ? text : undefined}
          className={cn(
            "flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 text-footnote transition-colors focus-visible:outline-2 focus-visible:outline-ring",
            active
              ? "bg-primary/10 font-semibold text-primary"
              : "text-foreground/80 hover:bg-accent hover:text-foreground",
          )}
        >
          <item.Icon className="size-4 shrink-0" aria-hidden />
          <span className={cn("truncate", compact && "sr-only")}>{text}</span>
          {needsAttention && (
            <>
              <span
                className="ms-auto size-2 shrink-0 rounded-full bg-[var(--status-heads-up)]"
                aria-hidden
              />
              <span className="sr-only">{tSidebar("needsAttention")}</span>
            </>
          )}
        </Link>
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      {!compact && (
        <label className="relative block">
          <span className="sr-only">{tSidebar("search")}</span>
          <Search
            className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tSidebar("search")}
            className="min-h-9 w-full rounded-lg border border-border bg-background ps-8 pe-2 text-footnote outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      )}
      {visibleGroups.map((group) => (
        <div key={group.titleKey}>
          <p
            className={cn(
              "mb-1 px-2.5 text-caption font-semibold uppercase tracking-wide text-muted-foreground",
              compact && "sr-only",
            )}
          >
            {tSidebar(group.titleKey)}
          </p>
          <ul className="flex flex-col gap-0.5">{group.items.map(row)}</ul>
        </div>
      ))}
      {query && visibleGroups.length === 0 && !helpVisible && (
        <p role="status" className="px-2.5 py-3 text-footnote text-muted-foreground">
          {tSidebar("noResults")}
        </p>
      )}
      {helpVisible && <ul className="border-t border-border pt-2">{row(SETTINGS_HELP)}</ul>}
    </div>
  );
}

/** /settings: every section as a row (icon, name, chevron) in six groups, then Help. */
export function SettingsIndex() {
  const tSidebar = useTranslations("settings.sidebar");
  const label = useItemLabel();
  const needsConnection = useNeedsConnection();
  const [query, setQuery] = useState("");
  const visibleGroups = SETTINGS_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => matches(item, label(item), query)),
  })).filter((group) => group.items.length > 0);
  const helpVisible = matches(SETTINGS_HELP, label(SETTINGS_HELP), query);
  const row = (item: NavItem) => {
    const needsAttention = item.href === "/settings/connections" && needsConnection;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          className="flex min-h-12 items-center gap-3 px-4 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <item.Icon className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex-1 truncate">{label(item)}</span>
          {needsAttention && (
            <>
              <span
                className="size-2 shrink-0 rounded-full bg-[var(--status-heads-up)]"
                aria-hidden
              />
              <span className="sr-only">{tSidebar("needsAttention")}</span>
            </>
          )}
          <ChevronRight
            className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
            aria-hidden
          />
        </Link>
      </li>
    );
  };
  return (
    <nav
      aria-label={tSidebar("title")}
      className="overflow-hidden rounded-2xl border border-border bg-card py-2 shadow-sm"
    >
      <label className="relative block px-4 py-2">
        <span className="sr-only">{tSidebar("search")}</span>
        <Search
          className="pointer-events-none absolute start-7 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={tSidebar("search")}
          className="min-h-10 w-full rounded-lg border border-border bg-background ps-8 pe-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      {visibleGroups.map((group) => (
        <div key={group.titleKey} className="pb-2">
          <h2 className="px-4 pb-1 pt-3 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
            {tSidebar(group.titleKey)}
          </h2>
          <ul>{group.items.map(row)}</ul>
        </div>
      ))}
      {query && visibleGroups.length === 0 && !helpVisible && (
        <p role="status" className="px-4 py-6 text-center text-sm text-muted-foreground">
          {tSidebar("noResults")}
        </p>
      )}
      {helpVisible && <ul className="border-t border-border pt-2">{row(SETTINGS_HELP)}</ul>}
    </nav>
  );
}
