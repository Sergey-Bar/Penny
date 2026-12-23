"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { uiText } from "@/content/ui-text";
import { useHousehold } from "@/hooks/use-household";
import { usePlan } from "@/hooks/use-plan";
import { LIFE_STAGES, currentStage } from "@/lib/life-stages";

/** Each stop points at a real part of the screen; one that is not on this screen size is left out. */
const STOPS = ["menu", "home", "quick", "pip", "profile"] as const;
type Stop = (typeof STOPS)[number] | "stage";
interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const GAP = 12;
const CARD = 340;

/** Without the scrollbar, so the card never slides under it. */
const viewW = () => document.documentElement.clientWidth;

const target = (stop: Stop): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour~="${stop}"]`)].find(
    (el) => el.getClientRects().length > 0,
  ) ?? null;

/** The guided look around the app: opens after setup and from Help, on Home with ?tour=1. */
export function AppTour() {
  const asked = useSearchParams().get("tour") === "1";
  const path = usePathname();
  return asked && path === "/" ? <Tour /> : null;
}

function Tour() {
  const t = useTranslations("tour");
  const locale = useLocale();
  const router = useRouter();
  const { household } = useHousehold();
  const { plan } = usePlan();
  const stageId = currentStage(household, plan)?.stageId;
  const stage = LIFE_STAGES.find((s) => s.id === stageId);
  const dialog = useRef<HTMLDialogElement>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const stop = stops[at];
  const last = at === stops.length - 1;

  const finish = useCallback(() => {
    dialog.current?.close();
    router.replace("/", { scroll: false });
  }, [router]);

  // Home fills in after it loads: wait for its first part, but never leave the reader without a tour.
  useEffect(() => {
    let tries = 0;
    const id = setInterval(() => {
      if (!target("home") && ++tries < 20) return;
      clearInterval(id);
      setStops([...STOPS.filter((s) => target(s)), "stage"]);
      dialog.current?.showModal();
    }, 150);
    return () => clearInterval(id);
  }, []);

  useLayoutEffect(() => {
    if (!stop) return;
    const place = () => {
      const el = target(stop);
      const h = cardRef.current?.offsetHeight ?? 200;
      const w = Math.min(CARD, viewW() - 2 * GAP);
      if (!el) {
        setBox(null);
        setCard({ top: Math.max(GAP, (innerHeight - h) / 2), left: (viewW() - w) / 2 });
        return;
      }
      const r = el.getBoundingClientRect();
      const top = Math.max(GAP / 2, r.top - 6);
      const bottom = Math.min(innerHeight - GAP / 2, r.bottom + 6);
      const b = { top, left: r.left - 6, width: r.width + 12, height: bottom - top };
      setBox(b);
      const clamp = (v: number, size: number, max: number) =>
        Math.min(Math.max(GAP, v), Math.max(GAP, max - size - GAP));
      // Beside a tall strip, otherwise under or over the part, whichever has room.
      if (b.height > innerHeight * 0.5 && b.width < viewW() * 0.4) {
        const before = b.left > viewW() / 2;
        setCard({
          top: clamp(b.top + 24, h, innerHeight),
          left: clamp(before ? b.left - w - GAP : b.left + b.width + GAP, w, viewW()),
        });
      } else {
        const below = b.top + b.height + GAP;
        setCard({
          top: clamp(below + h < innerHeight ? below : b.top - h - GAP, h, innerHeight),
          left: clamp(b.left + b.width / 2 - w / 2, w, viewW()),
        });
      }
    };
    target(stop)?.scrollIntoView({ block: "nearest" });
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [stop, stage]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      onCancel={(e) => {
        e.preventDefault();
        finish();
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent text-foreground backdrop:bg-transparent"
    >
      {stop && (
        <>
          {/* The lit part: everything around it is dimmed by one very large shadow. */}
          <div
            aria-hidden
            className="pointer-events-none fixed rounded-3xl shadow-[0_0_0_200vmax_rgb(10_12_16/58%)] transition-[top,left,width,height] duration-300 ease-[var(--ease-soft)] motion-reduce:transition-none"
            style={box ?? { top: "50%", left: "50%", width: 0, height: 0 }}
          />
          <div
            ref={cardRef}
            className="fixed rounded-3xl bg-popover p-5 text-popover-foreground shadow-2xl transition-[top,left] duration-300 ease-[var(--ease-soft)] motion-reduce:transition-none"
            style={{ ...(card ?? { top: GAP, left: GAP }), width: `min(${CARD}px, 100vw - 24px)` }}
          >
            <p className="text-caption text-muted-foreground tabular-nums">
              {t("progress", { n: at + 1, total: stops.length })}
            </p>
            <div aria-live="polite">
              <h2 id="tour-title" className="mt-1 text-lg font-semibold tracking-tight">
                {stop === "stage" && stage
                  ? t("stage_for", { stage: uiText(stage.title, locale) })
                  : t(`${stop}_title`)}
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-pretty text-muted-foreground">
                {stop === "stage" && stage
                  ? uiText(
                      stage.items.find((i) => i.id === stage.keyItem)?.text ?? stage.intro,
                      locale,
                    )
                  : t(`${stop}_body`)}
              </p>
            </div>
            <div className="mt-5 flex items-center gap-2">
              <Button
                key={stop}
                autoFocus
                onClick={() => (last ? finish() : setAt(at + 1))}
                className="min-h-11"
              >
                {last ? t("done") : t("next")} {!last && <Forward />}
              </Button>
              {last ? (
                <Link
                  href="/life"
                  className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-primary hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {t("stageLink")}
                </Link>
              ) : (
                <Button variant="ghost" onClick={finish} className="min-h-11">
                  {t("skip")}
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
