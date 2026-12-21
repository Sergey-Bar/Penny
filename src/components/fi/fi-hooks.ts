"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const TABS = ["fi", "safety", "tools"] as const;
export type Tab = (typeof TABS)[number];
const TAB_KEY = "fi-tab";

/** The tab lives in ?tab=; with no param, the last one you used is remembered on this device. */
export function useTab(): [Tab, (t: Tab) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = params.get("tab");
  const [stored, setStored] = useState<Tab>("fi");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(TAB_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
      if (raw && (TABS as readonly string[]).includes(raw)) setStored(raw as Tab);
    } catch {
      // Storage is blocked or full: only a remembered preference is lost.
    }
  }, []);
  const tab = fromUrl && (TABS as readonly string[]).includes(fromUrl) ? (fromUrl as Tab) : stored;
  return [
    tab,
    (next) => {
      setStored(next);
      try {
        localStorage.setItem(TAB_KEY, next);
      } catch {
        // Storage is blocked or full: only a remembered preference is lost.
      }
      router.replace(`${pathname}?tab=${next}`, { scroll: false });
    },
  ];
}

/** Per-viewer convenience: remember what was typed. Falls back silently where storage is blocked. */
export function useStored<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
      if (raw) setValue({ ...initial, ...JSON.parse(raw) });
    } catch {
      // Storage is blocked or full: only a remembered preference is lost.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the storage key changes; initial is a fallback shape
  }, [key]);
  return [
    value,
    (v: T) => {
      setValue(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        // Storage is blocked or full: only a remembered preference is lost.
      }
    },
  ];
}

export { TABS };
