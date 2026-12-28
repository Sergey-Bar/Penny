"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { PanelLeftIcon } from "lucide-react";
import { fetchJSON, getActivity, getHome } from "@/lib/api";
import { getLockStatus } from "@/components/settings/app-lock-card";
import { useSyncState } from "@/components/home/sync-status-pill";
import { useTranslations } from "next-intl";
import { ALL_TOOLS_PAGE, NAVIGATION_GROUPS, areaOf, navPath } from "@/lib/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { IconButton } from "@/components/ui/icon-button";
import { usePlan } from "@/hooks/use-plan";
import { WorkspaceSwitcher } from "./workspace-switcher";

/** One wheel notch moves one page; this is the pause before the next can. */
const WHEEL_COOLDOWN_MS = 350;

export function AppSidebar() {
  const pathname = navPath(usePathname(), useSearchParams().get("tab"));
  const router = useRouter();
  const t = useTranslations("nav");
  const tNavGroups = useTranslations("navGroups");
  const { setOpenMobile, toggleSidebar } = useSidebar();
  const lock = useQuery({ queryKey: ["lock"], queryFn: getLockStatus });
  const home = useQuery({ queryKey: ["home"], queryFn: () => getHome() });
  const { data: activity } = useQuery({
    queryKey: ["activity"],
    queryFn: getActivity,
    refetchInterval: (q) => (q.state.data?.sync.active ? 3000 : 15000),
    refetchIntervalInBackground: false,
  });
  const sync = useSyncState(home.data?.bankHealth ?? null, activity ?? null);
  const { plan } = usePlan();
  // Settings lives as an icon by the workspace, but the wheel still reaches it last.
  const pages = NAVIGATION_GROUPS.flatMap((group) => group.items);
  const toolsLabel = tNavGroups(`pages.${ALL_TOOLS_PAGE.key}`);
  const toolsActive = ALL_TOOLS_PAGE.match(pathname);
  const lastWheel = useRef(0);
  // Wheel over the menu steps through the pages, top to bottom.
  function onWheel(e: React.WheelEvent) {
    if (!plan.wheelPaging || Math.abs(e.deltaY) < 4) return;
    const now = e.timeStamp;
    if (now - lastWheel.current < WHEEL_COOLDOWN_MS) return;
    lastWheel.current = now;
    const list = pages;
    const i = list.findIndex((p) => p.match(pathname));
    const next =
      list[Math.min(list.length - 1, Math.max(0, (i < 0 ? 0 : i) + (e.deltaY > 0 ? 1 : -1)))];
    if (next && !next.match(pathname)) {
      e.preventDefault();
      router.push(next.href);
    }
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="pt-5" onWheel={onWheel}>
        {/* No logo row: the brand lives on the profile picker. Search and add are the quick bar at the bottom of every page. */}
        {/* Six places, each one tap. The pages inside a place are the tabs at the top of the page (SectionTabs). */}
        <SidebarGroup className="py-1">
          <SidebarMenu className="gap-1" data-tour="menu">
            {NAVIGATION_GROUPS.map((group) => {
              const active = areaOf(pathname)?.group === group;
              const label = tNavGroups(`groups.${group.key}`);
              return (
                <SidebarMenuItem key={group.key}>
                  <SidebarMenuButton
                    render={
                      <Link
                        href={group.items[0].href}
                        onClick={() => setOpenMobile(false)}
                        aria-current={active ? "page" : undefined}
                      >
                        <group.Icon aria-hidden />
                        <span>{label}</span>
                      </Link>
                    }
                    isActive={active}
                    tooltip={label}
                    className="press min-h-12 gap-3 font-medium data-[active=true]:font-semibold"
                  />
                </SidebarMenuItem>
              );
            })}
            <SidebarMenuItem>
              <SidebarMenuButton
                render={
                  <Link
                    href={ALL_TOOLS_PAGE.href}
                    onClick={() => setOpenMobile(false)}
                    aria-current={toolsActive ? "page" : undefined}
                  >
                    <ALL_TOOLS_PAGE.Icon aria-hidden />
                    <span>{toolsLabel}</span>
                  </Link>
                }
                tooltip={toolsLabel}
                isActive={toolsActive}
                className="press min-h-12 gap-3 font-medium data-[active=true]:font-semibold"
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-1 pb-4">
        {/* The profile opens a menu with accessibility, settings, help and lock; collapse sits beside it. */}
        <div className="flex items-center gap-1 group-data-[collapsible=icon]:flex-col">
          <div className="min-w-0 flex-1" data-tour="profile">
            <WorkspaceSwitcher
              onSettings={() => {
                setOpenMobile(false);
                router.push("/settings");
              }}
              sync={{
                label: sync.state.label,
                dot: sync.styles.dot,
                busy: sync.styles.pulse,
                alert: sync.state.tone === "error" || sync.state.tone === "warn",
              }}
              onLock={
                lock.data?.enabled
                  ? async () => {
                      await fetchJSON("/api/lock", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "lock" }),
                      });
                      router.replace("/lock");
                    }
                  : undefined
              }
            />
          </div>
          <IconButton
            label={t("toggleSidebar")}
            size="icon-sm"
            variant="ghost"
            onClick={toggleSidebar}
          >
            <PanelLeftIcon className="size-4 rtl:rotate-180" aria-hidden />
          </IconButton>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
