"use client";

import { LoadingRows } from "@/components/ui/skeleton";
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { CalendarPlus, ChevronLeft, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CardShell } from "@/components/home/card-shell";
import { addCalendarReminder, deleteCalendarReminder, getCalendar } from "@/lib/api";
import { addDays, israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";
import { calendarHeatmap } from "@/lib/calendar-heatmap";

const today = () => israelToday();

export function CalendarView() {
  const t = useTranslations("calendarPage");
  const locale = useLocale();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today());
  const [kind, setKind] = useState("all");
  const [view, setView] = useState<"month" | "week">("month");
  const calendar = useQuery({
    queryKey: ["calendar", "page"],
    queryFn: () => getCalendar(today(), addDays(today(), 120)),
  });
  const add = useMutation({
    mutationFn: () => addCalendarReminder({ title, date }),
    onSuccess: () => {
      setTitle("");
      toast.success(t("added"));
      void qc.invalidateQueries({ queryKey: ["calendar"] });
    },
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteCalendarReminder(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["calendar"] }),
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });
  const sourceLabel = (source: string) => {
    try {
      return t(`sources.${source}`);
    } catch {
      return source;
    }
  };

  const allEvents = calendar.data?.events ?? [];
  const events = kind === "all" ? allEvents : allEvents.filter((event) => event.kind === kind);
  const weekEvents = events
    .filter((event) => event.date >= today() && event.date <= addDays(today(), 7))
    .sort((a, b) => a.date.localeCompare(b.date));
  const heatmap = calendarHeatmap(events, today(), addDays(today(), 120));
  const byMonth = new Map<string, typeof events>();
  for (const event of events) {
    const key = event.date.slice(0, 7);
    const list = byMonth.get(key) ?? [];
    list.push(event);
    byMonth.set(key, list);
  }
  const monthLabel = (key: string) =>
    new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
      new Date(`${key}-01T12:00:00`),
    );
  const dayLabel = (value: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(
      new Date(`${value}T12:00:00`),
    );

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="xl:col-span-2">
        <CardShell className="h-auto">
          {calendar.isPending ? (
            <LoadingRows label={t("loading")} />
          ) : events.length ? (
            <div className="space-y-5">
              <section aria-label={t("heatmapTitle")}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{t("heatmapTitle")}</h3>
                  <p className="text-caption text-muted-foreground">{t("heatmapHint")}</p>
                </div>
                <div className="flex gap-1 overflow-x-auto pb-1">
                  {heatmap.cells.map((cell) => (
                    <span
                      key={cell.date}
                      title={`${cell.date} · ${cell.count} · ${shekels(cell.amount, locale)}`}
                      aria-label={`${cell.date} · ${cell.count} · ${shekels(cell.amount, locale)}`}
                      className={`h-6 w-3 shrink-0 rounded-sm ${
                        cell.level === 0
                          ? "bg-muted"
                          : cell.level === 1
                            ? "bg-primary/25"
                            : cell.level === 2
                              ? "bg-primary/45"
                              : cell.level === 3
                                ? "bg-primary/70"
                                : "bg-primary"
                      }`}
                    />
                  ))}
                </div>
              </section>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1">
                  {["all", "bill", "renewal", "deadline", "goal", "planned", "custom"].map(
                    (value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setKind(value)}
                        aria-pressed={kind === value}
                        className={`min-h-9 rounded-full px-3 text-footnote ${
                          kind === value
                            ? "bg-selection font-medium text-strong"
                            : "text-muted-foreground hover:bg-hover"
                        }`}
                      >
                        {value === "all" ? t("filterAll") : t(`kinds.${value}`)}
                      </button>
                    ),
                  )}
                </div>
                <div className="ms-auto flex gap-1">
                  <button
                    type="button"
                    onClick={() => setView("month")}
                    aria-pressed={view === "month"}
                    className={`min-h-9 rounded-full px-3 text-footnote ${
                      view === "month"
                        ? "bg-selection font-medium text-strong"
                        : "text-muted-foreground hover:bg-hover"
                    }`}
                  >
                    {t("viewMonth")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("week")}
                    aria-pressed={view === "week"}
                    className={`min-h-9 rounded-full px-3 text-footnote ${
                      view === "week"
                        ? "bg-selection font-medium text-strong"
                        : "text-muted-foreground hover:bg-hover"
                    }`}
                  >
                    {t("viewWeek")}
                  </button>
                </div>
              </div>

              {view === "week" ? (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">{t("nextSeven")}</h3>
                  <ul className="divide-y divide-border/60">
                    {weekEvents.map((event) => (
                      <li key={event.id} className="flex items-center gap-3 py-3">
                        <span className="w-14 shrink-0 text-caption tabular-nums text-muted-foreground">
                          {dayLabel(event.date)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{event.title}</p>
                          <p className="text-caption text-muted-foreground">
                            {t(`kinds.${event.kind}`)} · {sourceLabel(event.source)}
                          </p>
                        </div>
                        {event.amount != null && (
                          <span className="shrink-0 text-sm tabular-nums">
                            {shekels(event.amount, locale)}
                          </span>
                        )}
                      </li>
                    ))}
                    {weekEvents.length === 0 && (
                      <li className="px-3 py-3 text-sm text-muted-foreground">{t("weekEmpty")}</li>
                    )}
                  </ul>
                </section>
              ) : (
                [...byMonth.entries()].map(([key, list]) => (
                  <section key={key} className="space-y-2">
                    <h3 className="text-sm font-semibold">{monthLabel(key)}</h3>
                    <ul className="divide-y divide-border/60">
                      {list.map((event) => (
                        <li key={event.id} className="flex items-center gap-3 py-3">
                          <span className="w-14 shrink-0 text-caption tabular-nums text-muted-foreground">
                            {dayLabel(event.date)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{event.title}</p>
                            <p className="text-caption text-muted-foreground">
                              {t(`kinds.${event.kind}`)} · {sourceLabel(event.source)}
                              {event.endDate ? ` · ${t("until", { date: event.endDate })}` : ""}
                            </p>
                          </div>
                          {event.amount != null && (
                            <span className="shrink-0 text-sm tabular-nums">
                              {shekels(event.amount, locale)}
                            </span>
                          )}
                          {event.source === "calendar_reminders" && event.sourceId != null && (
                            <button
                              type="button"
                              aria-label={t("delete")}
                              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-accent"
                              onClick={() => remove.mutate(event.sourceId!)}
                            >
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          )}
                          {event.href && (
                            <Link
                              href={event.href}
                              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-accent"
                              aria-label={t("open")}
                            >
                              <ChevronLeft className="size-4 ltr:rotate-180" aria-hidden />
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          )}
        </CardShell>
      </div>

      <CardShell label={t("add")} className="h-auto">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) add.mutate();
          }}
        >
          <label className="block space-y-1.5 text-sm font-medium">
            {t("what")}
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              placeholder={t("placeholder")}
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            {t("when")}
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={!title.trim() || add.isPending}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            <CalendarPlus className="size-4" aria-hidden />
            {add.isPending ? t("working") : t("add")}
          </button>
          <p className="text-caption text-muted-foreground">{t("note")}</p>
        </form>
      </CardShell>
    </div>
  );
}
