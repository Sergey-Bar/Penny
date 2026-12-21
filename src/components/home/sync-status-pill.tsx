"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { formatLastSync } from "@/lib/formatters";
import { translateProviderName, useFormatterLabels } from "@/lib/i18n-data";
import type { ActivitySnapshot, HomeBankHealthItem } from "@/lib/types";

type PillTone = "ok" | "warn" | "error" | "muted" | "active";

interface PillState {
  tone: PillTone;
  label: string;
  detail: string | null;
  /** Oldest last sync (UTC, no zone), for the compact age. */
  since?: string | null;
}

const TONE_STYLES: Record<PillTone, { dot: string; text: string; ring: string; pulse: boolean }> = {
  ok: {
    dot: "bg-[var(--status-on-track)]",
    text: "text-foreground",
    ring: "ring-[color-mix(in_oklch,var(--status-on-track)_30%,var(--border))]",
    pulse: false,
  },
  warn: {
    dot: "bg-[var(--status-heads-up)]",
    text: "text-foreground",
    ring: "ring-[color-mix(in_oklch,var(--status-heads-up)_35%,var(--border))]",
    pulse: false,
  },
  error: {
    dot: "bg-[var(--status-over)]",
    text: "text-[var(--status-over)]",
    ring: "ring-[color-mix(in_oklch,var(--status-over)_45%,var(--border))]",
    pulse: false,
  },
  muted: {
    dot: "bg-muted-foreground/40",
    text: "text-muted-foreground",
    ring: "ring-border",
    pulse: false,
  },
  active: {
    dot: "bg-[var(--accent)]",
    text: "text-foreground",
    ring: "ring-[color-mix(in_oklch,var(--accent)_45%,var(--border))]",
    pulse: true,
  },
};

function formatElapsed(sinceIso: string | null, justNow: string): string {
  if (!sinceIso) return "";
  const start = new Date(sinceIso).getTime();
  const ageMs = Date.now() - start;
  if (!Number.isFinite(ageMs) || ageMs < 0) return justNow;
  const sec = Math.floor(ageMs / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return remSec > 0 ? `${min}m ${remSec}s` : `${min}m`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin > 0 ? `${hr}h ${remMin}m` : `${hr}h`;
}

function useTick(active: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
}

/** The sync status in words and tone: the pill's tooltip, and the line in the profile menu. */
export function useSyncState(
  items: HomeBankHealthItem[] | null,
  activity: ActivitySnapshot | null,
) {
  const tPill = useTranslations("syncPill");
  const tBanks = useTranslations("banks");
  const fmtLabels = useFormatterLabels();
  const syncActive = activity?.sync.active === true;
  const syncStale = activity?.sync.stale === true;
  useTick(syncActive);

  const baseState = useMemo<PillState>(() => {
    if (!items || items.length === 0) {
      return { tone: "muted", label: tPill("noBanksConnected"), detail: null };
    }

    const errors = items.filter((i) => i.status === "error");
    if (errors.length > 0) {
      return {
        tone: "error",
        label:
          errors.length === 1
            ? tPill("oneBankFailed")
            : tPill("banksFailed", { count: errors.length }),
        detail: errors
          .map((e) => translateProviderName(e.provider, e.providerName, tBanks))
          .join(", "),
      };
    }

    const okItems = items.filter((i) => i.status === "ok");
    const staleItems = items.filter((i) => i.status === "stale");
    const everSynced = items.filter((i) => i.lastSyncAt != null);

    if (everSynced.length === 0) {
      return { tone: "muted", label: tPill("neverSynced"), detail: null };
    }

    const oldestSync = everSynced.reduce<string | null>((oldest, i) => {
      if (!i.lastSyncAt) return oldest;
      if (!oldest) return i.lastSyncAt;
      return new Date(i.lastSyncAt + "Z").getTime() < new Date(oldest + "Z").getTime()
        ? i.lastSyncAt
        : oldest;
    }, null);

    if (staleItems.length > 0 && okItems.length === 0) {
      return {
        tone: "warn",
        label: tPill("lastSyncRelative", { time: formatLastSync(oldestSync, fmtLabels) }),
        since: oldestSync,
        detail: staleItems
          .map((s) => translateProviderName(s.provider, s.providerName, tBanks))
          .join(", "),
      };
    }

    return {
      tone: "ok",
      label: tPill("syncedRelative", { time: formatLastSync(oldestSync, fmtLabels) }),
      detail: null,
      since: oldestSync,
    };
  }, [items, tPill, tBanks, fmtLabels]);

  let state: PillState = baseState;
  if (syncActive && syncStale) {
    state = { tone: "warn", label: tPill("syncMayBeStuck"), detail: null };
  } else if (syncActive) {
    const elapsed = formatElapsed(activity?.sync.since ?? null, fmtLabels.justNow);
    state = {
      tone: "active",
      label: elapsed ? tPill("syncingNowElapsed", { elapsed }) : tPill("syncingNow"),
      detail: null,
    };
  }

  const styles = TONE_STYLES[state.tone];
  return { state, styles };
}
