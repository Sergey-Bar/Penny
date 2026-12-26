"use client";

import { useEffect, useRef, useState } from "react";
import { useIsHydrated } from "@/hooks/use-is-hydrated";
import { motionReduced } from "@/lib/a11y-prefs";

const DURATION_MS = 600;

const still = () =>
  motionReduced() ||
  (typeof document !== "undefined" && document.documentElement.dataset.studioMotion === "false");

/** A figure that runs to its new value (from zero the first time). With reduced motion it is simply the value. */
function useCountUp(value: number): number {
  // The server cannot know the motion setting, so the first client render must agree with its zero.
  const hydrated = useIsHydrated();
  const [shown, setShown] = useState(() => (hydrated && still() ? value : 0));
  const current = useRef(shown);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const instant = still();
    let start = 0;
    let frame = requestAnimationFrame(function step(now) {
      start ||= now;
      const p = instant ? 1 : Math.min(1, (now - start) / DURATION_MS);
      // Ease-out quart; the last frame lands on the exact value.
      current.current = p === 1 ? value : from + (value - from) * (1 - (1 - p) ** 4);
      setShown(current.current);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/** The same, for places that cannot call a hook (a figure drawn only once its data is there). */
export function CountUp({
  value,
  children,
}: {
  value: number;
  children: (shown: number) => React.ReactNode;
}) {
  return children(useCountUp(value));
}
