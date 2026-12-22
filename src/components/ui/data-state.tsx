"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Wallet } from "lucide-react";

export { EmptyState };

export interface QueryStateProps {
  loading?: boolean;
  error?: boolean;
  empty?: boolean;
  emptyState?: ReactNode;
  errorState?: ReactNode;
  onRetry?: () => void;
  /** Keep the last good result visible while a refresh is in flight or failed. */
  stale?: boolean;
  staleLabel?: ReactNode;
  /** Drop the border/padding when the caller already provides a card. */
  bare?: boolean;
  /** Full-page section layout with an icon, heading, explanation and the connect link. */
  page?: boolean;
  /** In page mode, the empty message describes an empty period rather than a fresh household. */
  period?: boolean;
  children?: ReactNode;
}

/**
 * The one loading/empty/error branch for a query. Loading is a skeleton, error is an alert with a
 * retry, empty is a labelled status, and only a ready result renders children. Page mode renders
 * the larger heading/explanation/connect section used by product pages.
 */
export function QueryState({
  loading = false,
  error = false,
  empty = false,
  emptyState,
  errorState,
  onRetry,
  stale = false,
  staleLabel,
  bare = false,
  page = false,
  period = false,
  children,
}: QueryStateProps) {
  const t = useTranslations("dataState");
  const className = bare ? "" : "rounded-xl border border-border bg-card p-4";
  if (page && loading)
    return (
      <div role="status" aria-busy="true" aria-label={t("loading")} className="space-y-4">
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  if (page) {
    return (
      <section className="rounded-3xl bg-card px-6 py-10 sm:px-10">
        <Wallet className="mb-5 size-7 text-muted-foreground" aria-hidden />
        <h2 className="text-xl font-semibold" role={error ? "alert" : "status"}>
          {t(error ? "error" : period ? "periodTitle" : "title")}
        </h2>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
          {t(error ? "errorHint" : period ? "periodHint" : "hint")}
        </p>
        {error && onRetry ? (
          <Button size="lg" onClick={onRetry} className="mt-6">
            {t("retry")}
          </Button>
        ) : (
          !error && (
            <Link
              href="/settings/connections"
              className={buttonVariants({ size: "lg", className: "mt-6" })}
            >
              {t("connect")}
              <Forward />
            </Link>
          )
        )}
      </section>
    );
  }
  if (loading)
    return (
      <div role="status" aria-busy="true" aria-label={t("loading")} className="space-y-2">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-5/6" />
        <Skeleton className="h-8 w-4/6" />
      </div>
    );
  if (error)
    return (
      errorState ?? (
        <EmptyState
          role="alert"
          icon={<Wallet className="size-6" />}
          title={t("error")}
          description={t("errorHint")}
          action={
            onRetry ? (
              <Button size="sm" onClick={onRetry}>
                {t("retry")}
              </Button>
            ) : undefined
          }
          className={className}
        />
      )
    );
  if (empty)
    return (
      emptyState ?? (
        <EmptyState
          icon={<Wallet className="size-6" />}
          title={t("periodTitle")}
          description={t("periodHint")}
          className={className}
        />
      )
    );
  if (stale)
    return (
      <div className="space-y-2">
        <p
          role="status"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-footnote text-amber-800 dark:text-amber-200"
        >
          {staleLabel ?? t("stale")}
        </p>
        {children}
      </div>
    );
  return <>{children}</>;
}
