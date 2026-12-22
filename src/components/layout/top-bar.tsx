"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { CommandPalette, OPEN_INLINE_SEARCH } from "./command-palette";
import { cn } from "@/lib/utils";
import { useDemoState } from "@/lib/demo";

/** The row above every page on wide screens: search alone. Add and settings are in the side menu, Pip and the alerts in the far one. */
export function TopBar() {
  const t = useTranslations("topBar");
  const demo = useDemoState();
  const demoActive = demo.data?.active === true;
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Demo mode refuses writes; do not make N a dead shortcut there.
      if (demoActive) return;
      const typing =
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        router.push("/transactions?add=1");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, demoActive]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const open = () => setSearching(true);
    window.addEventListener(OPEN_INLINE_SEARCH, open);
    return () => window.removeEventListener(OPEN_INLINE_SEARCH, open);
  }, []);
  return (
    <div className="hidden md:block">
      <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-end gap-2 px-6 pt-3 lg:px-8">
        {/* Search widens in place into the live search (Ctrl K or / too); its results open below. */}
        <div
          data-search-root
          className={cn(
            "relative me-auto flex h-11 items-center rounded-full bg-card transition-[width] duration-300 ease-[var(--ease-soft)] motion-reduce:transition-none",
            searching ? "w-[26rem]" : "w-60",
          )}
        >
          {searching ? (
            <CommandPalette
              placeholder={t("search")}
              onClose={() => setSearching(false)}
              dropDown
            />
          ) : (
            <button
              type="button"
              onClick={() => setSearching(true)}
              title={`${t("search")} (Ctrl K)`}
              aria-keyshortcuts="Control+K Meta+K /"
              className="flex h-11 w-full items-center gap-3 rounded-full px-4 text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Search className="size-4" aria-hidden />
              {t("search")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
