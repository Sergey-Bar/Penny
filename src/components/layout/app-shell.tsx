"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { AlertNotifier } from "./alert-notifier";
import { UpdateBanner } from "./update-banner";
import { UsageNoticeBanner } from "./usage-notice-banner";
import { UsagePing } from "./usage-ping";
import { DemoBanner } from "@/components/demo/demo-banner";
import { BottomBar } from "./bottom-bar";
import { QuickBar } from "./quick-bar";
import { AppTour } from "./app-tour";
import { OPEN_COMMAND_PALETTE } from "./command-palette";
import { SideRail, type SideRailState } from "./side-rail";
import { PrivacyHotkey } from "@/components/settings/privacy-mode-switch";
import { useTranslations } from "next-intl";
import { areaOf, navPath } from "@/lib/navigation";
import { SETTINGS_GROUPS, SETTINGS_HELP } from "@/components/settings/settings-sidebar";
import { InfoTip } from "@/components/ui/info-tip";
import { usePathname, useSearchParams } from "next/navigation";
import { usePlan } from "@/hooks/use-plan";
import { wantsExplanations } from "@/lib/plan";
import { pagePurposeKey } from "@/lib/orientation";
import { Search } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { MobileDock } from "./mobile-dock";
import { PetMini } from "@/components/home/pet-card";
import { PipLife } from "@/components/home/pip-life";
import { GlobalOtpDialog } from "@/components/layout/global-otp-dialog";
import { SectionTabs } from "./section-tabs";
import { PipDock } from "@/components/pip/pip-dock";
import { InstallPrompt } from "@/components/pwa/install-prompt";

/** Lives in the root layout so the collapsed state survives page changes. */
export function SidebarRoot({
  defaultOpen,
  children,
}: {
  defaultOpen: boolean;
  children: ReactNode;
}) {
  return <SidebarProvider defaultOpen={defaultOpen}>{children}</SidebarProvider>;
}

// Screens without the app's frame: the lock screen, "who's using", the access sign-in, first-run setup and
// the v3 runtime (which renders its own V3Shell so no legacy sidebar/top bar/queries mount).
const FRAMELESS = ["/lock", "/profiles", "/access", "/setup", "/v3"];

/**
 * The app's frame (side menu, quick bar, side rail, dock), mounted once in the root layout so it stays put
 * while pages change: only the content under the title and tabs fades in. Settings keep their own menu card mounted the same way.
 */
export function PersistentShell({ children, rail }: { children: ReactNode; rail: SideRailState }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  if (FRAMELESS.some((p) => pathname === p || pathname.startsWith(p + "/"))) return <>{children}</>;
  // Settings animate inside their own frame (see SettingsFrame), so the frame itself is not re-keyed per section.
  const key = pathname.startsWith("/settings") ? "/settings" : pathname;
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-background focus:px-5 focus:py-3 focus:outline-2"
      >
        {t("skipToContent")}
      </a>
      <AppSidebar />
      <SidebarInset id="main-content" tabIndex={-1} className="mobile-dock-content">
        <UpdateBanner />
        <UsageNoticeBanner />
        <UsagePing />
        <DemoBanner />
        <InstallPrompt />
        <div key={key} className="page-in">
          {children}
        </div>
        <QuickBar />
        <AlertNotifier />
        <PipDock />
        <BottomBar />
        <PrivacyHotkey />
        <PipLife />
        <GlobalOtpDialog />
        <Suspense fallback={null}>
          <AppTour />
        </Suspense>
      </SidebarInset>
      <SideRail initial={rail} />
      <MobileDock />
    </>
  );
}

/** Pages still wrap themselves in this; the frame itself now lives in the root layout (PersistentShell). */
export function AppShell({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/** One quiet row: the page title (and its context line) on the start, the page's few actions on the end. Sticks on scroll. */
export function PageHeader({
  title,
  meta,
  actions,
  largeTitle = true,
  titleSlot,
  forceTitle = false,
}: {
  /** Sits in the title's place where the title is hidden: the way back to Home from its two detail pages. */
  titleSlot?: ReactNode;
  title: string;
  meta?: string;
  actions?: ReactNode;
  /** Off where the page opens with its own big heading (Home's greeting, a purple hero card); the title stays for screen readers. */
  largeTitle?: boolean;
  /** Show `title` even on Home, for a Home tab with its own named screen (the Money Center tab). */
  forceTitle?: boolean;
}) {
  const tNav = useTranslations("nav");
  const tPurpose = useTranslations("purpose");
  const tNavGroups = useTranslations("navGroups");
  const pathname = usePathname();
  // Pages that share an area with tabs show the area's name, so the title never disagrees with the menu.
  const tRoot = useTranslations();
  const tSettings = useTranslations("settings.sidebar");
  // The title is always the name the menu uses: a settings section's own name, the dashboard for both of its views.
  const settingsItem = pathname.startsWith("/settings/")
    ? [...SETTINGS_GROUPS.flatMap((g) => g.items), SETTINGS_HELP].find((i) => i.match(pathname))
    : undefined;
  const at = navPath(pathname, useSearchParams().get("tab"));
  const own = settingsItem ? undefined : areaOf(at)?.page;
  const page = own?.href === at ? own : undefined;
  const heading = settingsItem
    ? settingsItem.labelKey.includes(".")
      ? tRoot(settingsItem.labelKey)
      : tSettings(settingsItem.labelKey)
    : forceTitle
      ? title
      : pathname === "/" || pathname === "/focus"
        ? tNavGroups("groups.home")
        : page
          ? tNavGroups(`pages.${page.key}`)
          : title;
  // The dashboard speaks for itself: its title is kept for screen readers and the tab, not shown.
  const hideTitle = !forceTitle && (pathname === "/" || pathname === "/focus");
  const { plan } = usePlan();
  // One plain line on what this page is for, only for those who asked for more explanations.
  const key = wantsExplanations(plan) ? pagePurposeKey(pathname) : null;
  const purpose = key && largeTitle && tPurpose.has(key) ? tPurpose(key) : null;
  const [scrolled, setScrolled] = useState(false);
  // Every page sets its own tab title, so tabs, history and screen readers can tell pages apart.
  // The framework writes its own <title> after the page streams in, which put every tab back to the bare product name;
  // the page's title is kept by setting it again whenever that happens.
  useEffect(() => {
    const want = `${heading} · Penny`;
    const apply = () => {
      if (document.title !== want) document.title = want;
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [heading]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Publishes the sticky header's height as --app-header-h, so sticky list headers (week rows) sit just under it.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    // On <body>: the theme script rewrites <html>'s style attribute.
    const publish = () => document.body.style.setProperty("--app-header-h", `${el.offsetHeight}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <header
      ref={headerRef}
      data-page-header
      className={`sticky top-0 z-20 transition-[box-shadow,background-color] duration-150 ${scrolled ? "header-bar shadow-[0_0.5px_0_var(--border)]" : "bg-transparent"}`}
    >
      {/* Nothing to show on desktop folds the row away, but the menu keeps its corner: it is the only way around in Simple mode. */}
      <div
        className={`mx-auto grid min-h-17 max-w-5xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 md:gap-x-0 md:px-6 lg:px-8 ${hideTitle && !actions && !titleSlot ? "md:min-h-0 md:py-0" : ""}`}
      >
        {/* The menu sits at the page's top corner: Simple mode's own hamburger, or the side menu's trigger on phones. */}
        <div className="col-start-1 row-start-1 -ms-1 flex items-center gap-1 self-center justify-self-start">
          <div className="flex items-center gap-1 md:hidden">
            <SidebarTrigger />
            <IconButton
              label={tNav("search")}
              variant="ghost"
              size="icon-sm"
              data-tour="quick"
              onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE))}
            >
              <Search aria-hidden />
            </IconButton>
            <PetMini />
          </div>
        </div>
        {/* self-start: the title sits on the same line on every page, with or without a meta line under it. */}
        <div className="col-start-2 row-start-1 flex min-w-0 flex-col items-start text-start">
          {hideTitle && titleSlot ? <div className="w-full">{titleSlot}</div> : null}
          {/* Room is kept for the "i" that hangs off the title's end, so a long title cannot push it off a phone screen. */}
          <div
            className={`relative min-w-0 ${purpose || (meta && meta.length > 24) ? "max-w-[calc(100%-2.75rem)]" : "max-w-full"}`}
          >
            <h1
              title={heading}
              className={
                hideTitle
                  ? "sr-only"
                  : `truncate text-[1.625rem] leading-8 font-bold tracking-tight ${heading.length > 18 ? "max-sm:text-lg max-sm:leading-8" : ""}`
              }
            >
              {heading}
            </h1>
            {/* The "i" hangs off the title's end so the title itself stays on the center line. */}
            <span className="absolute start-full top-1/2 flex -translate-y-1/2 items-center">
              {meta && meta.length > 24 && <InfoTip text={meta} />}
              {purpose && <InfoTip text={purpose} />}
            </span>
          </div>
          {/* Short context (a month) on its own line under the title. */}
          {meta && meta.length <= 24 && (
            <p className="truncate text-footnote text-muted-foreground">{meta}</p>
          )}
        </div>
        <div className="col-start-3 row-start-1 flex flex-wrap items-center justify-end gap-2 md:ps-4 max-sm:col-span-3 max-sm:col-start-1 max-sm:row-start-2 max-sm:justify-center">
          {actions}
        </div>
      </div>
      <Suspense fallback={null}>
        <SectionTabs />
      </Suspense>
    </header>
  );
}
