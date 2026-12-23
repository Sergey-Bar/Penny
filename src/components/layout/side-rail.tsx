"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Bell, ChevronsRight } from "lucide-react";
import { getSuggestions } from "@/lib/api";
import { SuggestionsCard } from "@/components/home/suggestions-card";
import { NotificationsList, useNotifications } from "./notifications-list";
import { usePip } from "@/components/home/pet-card";

/** Open or closed, remembered in a cookie so the server already draws the right width. */
const SIDE_RAIL_COOKIE = "side_rail";
export type SideRailState = "open" | "closed";

/** How many suggestions are waiting. */
function useAlertCount() {
  const { data } = useQuery({ queryKey: ["suggestions"], queryFn: getSuggestions });
  return data?.suggestions.length ?? 0;
}

/**
 * Pip's own side bar, always there on the far edge (wide screens): what Pip sees, what happened, what is worth
 * doing. Folded (the default), it is a narrow strip: Pip, the bell with its count and what is inside.
 */
export function SideRail({ initial }: { initial: SideRailState }) {
  const t = useTranslations("sideRail");
  const [state, setState] = useState(initial);
  const [toggled, setToggled] = useState(false);
  const pip = usePip();
  const count = useAlertCount();
  const { fresh } = useNotifications();
  // Pip's count already includes the new events; without Pip, events and suggestions.
  const total = pip ? pip.count : count + fresh.length;
  const toggle = (open: boolean) => {
    setToggled(true);
    setState(open ? "open" : "closed");
    document.cookie = `${SIDE_RAIL_COOKIE}=${open ? "open" : "closed"}; path=/; max-age=31536000; samesite=lax`;
  };
  const open = state === "open";

  return (
    // One panel that grows and shrinks in width, pushing the page, with its content fading in once there is room.
    <aside
      aria-label={pip?.name ?? t("title")}
      data-tour="pip"
      className={`glass-pane sticky top-2 my-2 me-2 hidden h-[calc(100svh-1rem)] shrink-0 overflow-hidden rounded-3xl bg-card md:flex ${open ? "w-[22rem]" : "w-14"} ${toggled ? "transition-[width] duration-300 ease-[var(--ease-soft)] motion-reduce:transition-none" : ""}`}
    >
      {!open && (
        <button
          type="button"
          onClick={() => toggle(true)}
          aria-expanded={false}
          title={t("open")}
          className="flex w-14 shrink-0 flex-col items-center gap-5 py-5 hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="sr-only">{total ? t("openCount", { count: total }) : t("open")}</span>
          <ChevronsRight className="size-4 text-muted-foreground ltr:rotate-180" aria-hidden />
          {pip && <span aria-hidden>{pip.face(30)}</span>}
          <span className="relative" aria-hidden>
            <Bell className="size-5" />
            {total > 0 && (
              <span
                data-testid="alert-badge"
                className="absolute -end-2.5 -top-2.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-caption font-semibold leading-5 text-primary-foreground tabular-nums"
              >
                {total > 9 ? "9+" : total}
              </span>
            )}
          </span>
          <span aria-hidden className="text-footnote font-medium [writing-mode:vertical-rl]">
            {t("title")}
          </span>
        </button>
      )}
      <div
        className={`${open ? "flex" : "hidden"} w-[22rem] shrink-0 flex-col motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300`}
      >
        <div className="flex min-h-20 items-center gap-3 px-5 pt-2">
          {/* One header for the one panel: Pip's own, or the plain title when Pip is off. */}
          {pip && (
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-selection">
              {pip.face(36)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold tracking-tight">{pip?.name ?? t("title")}</h2>
            {pip && <p className="text-xs text-muted-foreground">{pip.mood}</p>}
          </div>
          <button
            type="button"
            onClick={() => toggle(false)}
            aria-expanded
            aria-label={t("close")}
            title={t("close")}
            className="press grid size-11 place-items-center rounded-full bg-hover hover:bg-press focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronsRight className="size-4 rtl:rotate-180" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pt-2 pb-6">
          {!pip && <NotificationsList />}
          {pip && <section aria-label={pip.name}>{pip.body(() => {})}</section>}
          <section aria-labelledby="rail-alerts">
            <h3 id="rail-alerts" className="mb-2 text-sm font-semibold">
              {t("alerts")}
              {count > 0 && (
                <span className="ms-1.5 text-muted-foreground tabular-nums">{count}</span>
              )}
            </h3>
            <SuggestionsCard
              bare
              limit={3}
              href="/more"
              empty={
                <p className="py-4 text-center text-footnote text-muted-foreground">{t("empty")}</p>
              }
            />
          </section>
        </div>
      </div>
    </aside>
  );
}
