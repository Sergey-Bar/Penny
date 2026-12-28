"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, CalendarClock, CheckCircle2, Flag } from "lucide-react";
import { getNotifications } from "@/lib/api";
import { markAllRead, unread, type AppNotification } from "@/lib/notifications";
import { shekels } from "@/lib/money";
import { cn } from "@/lib/utils";

// Read state is per browser: which events this person has already seen.
const KEY = "penny.readNotifications";
const listeners = new Set<() => void>();
const readRaw = () => {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
};
const parse = (raw: string): string[] => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
function saveRead(keys: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(keys));
  } catch {
    // Storage is blocked or full: only a remembered preference is lost.
  }
  listeners.forEach((l) => l());
}

const ICON = {
  syncDone: CheckCircle2,
  syncFailed: AlertTriangle,
  goalReached: Flag,
  billDue: CalendarClock,
} as const;
const TONE = {
  syncDone: "text-status-on-track bg-status-on-track/10",
  syncFailed: "text-expense bg-expense/10",
  goalReached: "text-primary bg-primary/10",
  billDue: "text-[var(--status-heads-up)] bg-[var(--status-heads-up)]/10",
} as const;

/** What happened (a sync finished or failed, a goal reached, a bill due) and which of it is still unread. */
export function useNotifications() {
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: getNotifications,
    refetchInterval: 5 * 60_000,
  });
  const read = parse(
    useSyncExternalStore(
      (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      readRaw,
      () => "[]",
    ),
  );
  const items = data?.items ?? [];
  const fresh = unread(items, read);
  return {
    items,
    fresh,
    markRead: (key: string) =>
      saveRead([...read.filter((k) => items.some((i) => i.key === k)), key]),
    markAll: () => saveRead(markAllRead(items)),
  };
}

/** The events themselves, inside Pip's panel. Nothing at all when nothing happened. */
export function NotificationsList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("notifications");
  const tBanks = useTranslations("banks");
  const locale = useLocale();
  const { items, fresh, markRead, markAll } = useNotifications();
  const errors = useTranslations("syncErrors");
  const bank = (id: string) => (tBanks.has(`${id}.name`) ? tBanks(`${id}.name`) : id);
  const when = (at: string | null) =>
    at
      ? new Intl.DateTimeFormat(locale, {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(at.replace(" ", "T") + "Z"))
      : null;
  const text = (n: AppNotification) =>
    n.kind === "syncDone"
      ? t("syncDone", { bank: bank(n.provider), count: n.count })
      : n.kind === "syncFailed"
        ? n.manualVerification
          ? errors("hapoalimManualRequired")
          : t("syncFailed", { bank: bank(n.provider) })
        : n.kind === "billDue"
          ? t("billDue", { name: n.name, amount: shekels(n.amount, locale), days: n.daysLeft })
          : t("goalReached", { name: n.name, amount: shekels(n.amount, locale) });

  if (items.length === 0) return null;
  return (
    <section aria-labelledby="notifications-title">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 id="notifications-title" className="text-sm font-semibold">
          {t("label")}
        </h3>
        {fresh.length > 0 && (
          <button
            type="button"
            onClick={markAll}
            className="min-h-11 rounded-full px-3 text-footnote font-medium text-primary hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t("markAll")}
          </button>
        )}
      </div>
      <ul className="-mx-3">
        {items.map((n) => {
          const Icon = ICON[n.kind];
          const isNew = fresh.includes(n);
          return (
            <li key={n.key}>
              <Link
                href={n.href}
                onClick={() => {
                  markRead(n.key);
                  onNavigate?.();
                }}
                className={cn(
                  "flex min-h-16 items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                )}
              >
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-full",
                    TONE[n.kind],
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", isNew && "font-semibold")}>{text(n)}</span>
                  {when(n.at) && (
                    <span className="block text-xs text-muted-foreground">{when(n.at)}</span>
                  )}
                </span>
                {isNew && (
                  <span className="size-2 shrink-0 rounded-full bg-primary" aria-label={t("new")} />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
