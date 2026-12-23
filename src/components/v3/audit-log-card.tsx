"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/core";

interface AuditEntryView {
  id: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  before: unknown;
  after: unknown;
}

interface AuditPageView {
  entries: AuditEntryView[];
  nextBefore: number | null;
}

const FILTERS = [
  { value: "", key: "filterAll" },
  { value: "data", key: "filterData" },
  { value: "mcp", key: "filterMcp" },
  { value: "pip", key: "filterAi" },
  { value: "setting", key: "filterSettings" },
] as const;

function dateLocale(locale: string): string {
  if (locale === "he") return "he-IL";
  if (locale === "ru") return "ru-RU";
  if (locale === "fr") return "fr-FR";
  return "en-GB";
}

function previewJson(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  try {
    const text = JSON.stringify(value, null, 2);
    return text.length > 2000 ? `${text.slice(0, 2000)}\n…` : text;
  } catch {
    return null;
  }
}

/**
 * Audit history list: one action prefix filter, a cursor-paginated list ("load older actions")
 * and expandable before/after JSON. Admin-only at both the page and the API.
 */
export function V3AuditLogCard({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("v3Audit");
  const locale = useLocale();
  const [filter, setFilter] = useState("");

  const format = useMemo(
    () =>
      new Intl.DateTimeFormat(dateLocale(locale), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jerusalem",
      }),
    [locale],
  );

  const query = useInfiniteQuery({
    queryKey: ["v3-audit", workspaceId, filter],
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }): Promise<AuditPageView> => {
      const params = new URLSearchParams({ limit: "25" });
      if (pageParam) params.set("before", String(pageParam));
      if (filter) params.set("action", filter);
      const response = await apiFetch(`/api/v3/audit?${params.toString()}`, {
        headers: { "x-workspace-id": workspaceId },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`http_${response.status}`);
      return (await response.json()) as AuditPageView;
    },
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });

  const entries = query.data?.pages.flatMap((page) => page.entries) ?? [];

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4"
      aria-labelledby="audit-history-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="size-5 text-muted-foreground" aria-hidden />
          <h2 id="audit-history-title" className="text-lg font-semibold">
            {t("title")}
          </h2>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("filterLabel")}</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="min-h-10 rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
          >
            {FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.key)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4">
        {query.isPending ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : query.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
            <span>{t("error")}</span>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t("retry")}
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {entries.map((entry) => {
              const before = previewJson(entry.before);
              const after = previewJson(entry.after);
              return (
                <li key={entry.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-xs text-muted-foreground" dir="ltr">
                      #{entry.id}
                    </span>
                    <span className="font-medium" dir="ltr">
                      {entry.action}
                    </span>
                    <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                      {t("actor")}: {entry.actor}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("entity")}: <span dir="ltr">{entry.entityType}</span>
                      {entry.entityId ? <span dir="ltr"> #{entry.entityId}</span> : null}
                    </span>
                    <time className="ms-auto text-xs text-muted-foreground tabular-nums" dir="ltr">
                      {format.format(new Date(entry.createdAt))}
                    </time>
                  </div>
                  {before || after ? (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer text-muted-foreground">
                        {t("details")}
                      </summary>
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        {before ? (
                          <div>
                            <p className="mb-1 font-medium text-muted-foreground">before</p>
                            <pre
                              dir="ltr"
                              className="max-h-60 overflow-auto rounded-lg border border-border bg-background p-2 text-xs"
                            >
                              {before}
                            </pre>
                          </div>
                        ) : null}
                        {after ? (
                          <div>
                            <p className="mb-1 font-medium text-muted-foreground">after</p>
                            <pre
                              dir="ltr"
                              className="max-h-60 overflow-auto rounded-lg border border-border bg-background p-2 text-xs"
                            >
                              {after}
                            </pre>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {query.hasNextPage ? (
        <div className="mt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {query.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
