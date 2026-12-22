"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarClock,
  Calculator,
  Database,
  FileText,
  HandCoins,
  Home,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  Moon,
  Repeat,
  Send,
  Settings as SettingsIcon,
  Sun,
  Tags,
  Target,
  TrendingUp,
  Users,
  Wallet,
  X,
  RefreshCw,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useStudio } from "@/components/studio-provider";
import { OfflineQueueStatus } from "@/components/v3/offline-queue-status";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { LOCALE_COOKIE, type Locale } from "@/i18n/routing";
import { COMMUNITY_LINKS } from "@/lib/community";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/v3", key: "today", Icon: LayoutDashboard },
  { href: "/v3/money", key: "money", Icon: Wallet },
  { href: "/v3/recap", key: "recap", Icon: FileText },
  { href: "/v3/planned", key: "planned", Icon: CalendarClock },
  { href: "/v3/rules", key: "rules", Icon: Repeat },
  { href: "/v3/categories", key: "categories", Icon: Tags },
  { href: "/v3/plan", key: "plan", Icon: Target },
  { href: "/v3/planning", key: "planning", Icon: Calculator },
  { href: "/v3/wealth", key: "wealth", Icon: TrendingUp },
  { href: "/v3/obligations", key: "obligations", Icon: HandCoins },
  { href: "/v3/household", key: "household", Icon: Users },
  { href: "/v3/sync", key: "sync", Icon: RefreshCw },
  { href: "/v3/data", key: "data", Icon: Database },
  { href: "/v3/settings", key: "settings", Icon: SettingsIcon },
] as const;

const LANGUAGES: { value: Locale; label: string }[] = [
  { value: "he", label: "עברית" },
  { value: "en", label: "English" },
  { value: "ru", label: "Русский" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/v3") return pathname === "/v3";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("v3");
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {NAV.map(({ href, key, Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "bg-primary/12 text-primary"
                  : "text-muted-foreground hover:bg-hover hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span>{t(key)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Brand() {
  const t = useTranslations("v3");
  return (
    <Link
      href="/v3"
      className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Home className="size-5 text-primary" aria-hidden />
      <span>
        Penny <span className="text-primary">v3</span>
        <span className="sr-only"> — {t("title")}</span>
      </span>
    </Link>
  );
}

function CommunityLinks({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("v3");
  const linkClass =
    "flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <div className="border-t border-border px-3 pb-1 pt-3">
      <p className="pb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
        {t("community")}
      </p>
      <ul className="space-y-0.5">
        <li>
          <a
            href={COMMUNITY_LINKS.telegram}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNavigate}
            className={linkClass}
          >
            <Send className="size-4 shrink-0" aria-hidden />
            <span>{t("communityTelegram")}</span>
          </a>
        </li>
        <li>
          <a
            href={COMMUNITY_LINKS.discord}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNavigate}
            className={linkClass}
          >
            <MessagesSquare className="size-4 shrink-0" aria-hidden />
            <span>{t("communityDiscord")}</span>
          </a>
        </li>
      </ul>
    </div>
  );
}

export function V3Shell({ children }: { children: ReactNode }) {
  const t = useTranslations("v3");
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale() as Locale;
  const { preferences, save, resolvedStudioTheme } = useStudio();
  // The drawer belongs to the path it was opened on, so navigating closes it without an effect.
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const mobileOpen = mobileOpenPath === pathname;
  const setMobileOpen = (open: boolean) => setMobileOpenPath(open ? pathname : null);
  const dark = resolvedStudioTheme === "midnight";
  const current = NAV.find((item) => isActive(pathname, item.href));

  useEffect(() => {
    document.title = current ? `${t(current.key)} · Penny` : t("title");
  }, [current, pathname, t]);

  function changeLocale(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }

  function toggleTheme() {
    save({ ...preferences, theme: dark ? "pearl" : "midnight" });
  }

  const controls = (
    <div className="flex items-center gap-2">
      <OfflineQueueStatus />
      <label className="sr-only" htmlFor="v3-language">
        {t("language")}
      </label>
      <select
        id="v3-language"
        value={locale}
        onChange={(event) => changeLocale(event.target.value as Locale)}
        aria-label={t("language")}
        className="h-10 rounded-xl border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
      >
        {LANGUAGES.map((language) => (
          <option key={language.value} value={language.value} lang={language.value}>
            {language.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={dark ? t("themeToLight") : t("themeToDark")}
        title={dark ? t("themeToLight") : t("themeToDark")}
        className="grid size-10 place-items-center rounded-xl border border-border bg-card text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {dark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh w-full min-w-0 overflow-x-clip bg-background text-foreground md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-background focus:px-5 focus:py-3 focus:outline-2"
      >
        {t("skipToContent")}
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto border-e border-border bg-card/60 p-3 md:flex">
        <Brand />
        <nav aria-label={t("navigation")} className="min-h-0 flex-1">
          <NavLinks />
        </nav>
        <CommunityLinks />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
          <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-3 px-4 md:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t("openMenu")}
              aria-expanded={mobileOpen}
              className="grid size-10 place-items-center rounded-xl border border-border bg-card md:hidden focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Menu className="size-5" aria-hidden />
            </button>
            <div className="min-w-0 flex-1 truncate md:hidden">
              <Brand />
            </div>
            <p className="hidden min-w-0 flex-1 truncate text-lg font-semibold tracking-tight md:block">
              {current ? t(current.key) : t("title")}
            </p>
            <div className="ms-auto shrink-0">{controls}</div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none md:px-8"
        >
          {children}
        </main>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side={locale === "he" ? "right" : "left"}
          className="w-[min(20rem,85vw)] overflow-y-auto p-0"
        >
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <SheetTitle className="text-base font-semibold">{t("menu")}</SheetTitle>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t("closeMenu")}
              className="grid size-10 place-items-center rounded-xl hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="p-3">
            <Brand />
            <nav aria-label={t("navigation")} className="mt-3">
              <NavLinks onNavigate={() => setMobileOpen(false)} />
            </nav>
            <div className="mt-3">
              <CommunityLinks onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <InstallPrompt />
    </div>
  );
}
