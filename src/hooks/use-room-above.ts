import { useEffect, type RefObject } from "react";

/**
 * Keeps `--room-above` on the element: the visible height above it. A phone's keyboard moves the visible part of the
 * page without changing `dvh`, so a panel sized by `dvh` alone runs off the top of the screen.
 */
export function useRoomAbove(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const room = el.getBoundingClientRect().top - viewport.offsetTop - 16;
      el.style.setProperty("--room-above", `${Math.max(Math.round(room), 96)}px`);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [ref, active]);
}
