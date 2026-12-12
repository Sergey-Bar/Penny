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
  /** Drop the border/padding when the caller already provides a card. */
  bare?: boolean;
  children: ReactNode;
}

/**
 * The one loading/empty/error branch for a query. Loading is a skeleton, error is an alert with a
 * retry, empty is a labelled status, and only a ready result renders children.
 */
export function QueryState({
  loading = false,
  error = false,
  empty = false,
  emptyState,
  errorState,
  onRetry,
  bare = false,
  children,
}: QueryStateProps) {
  const t = useTranslations("dataState");
  const className = bare ? "" : "rounded-xl border border-border bg-card p-4";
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
  return <>{children}</>;
}
export function DataState({
  error = false,
  loading = false,
  onRetry,
  period = false,
}: {
  error?: boolean;
  loading?: boolean;
  onRetry?: () => void;
  period?: boolean;
}) {
  const t = useTranslations("dataState");
  return (
    <section
      className="rounded-2xl border border-border/60 bg-card px-6 py-10 sm:px-10"
      aria-busy={loading}
    >
      <Wallet className="mb-5 size-7 text-muted-foreground" aria-hidden />
      <h2 className="text-xl font-semibold" role={error ? "alert" : "status"}>
        {t(loading ? "loading" : error ? "error" : period ? "periodTitle" : "title")}
      </h2>
      {!loading && (
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
          {t(error ? "errorHint" : period ? "periodHint" : "hint")}
        </p>
      )}
      {error && onRetry ? (
        <Button size="lg" onClick={onRetry} className="mt-6">
          {t("retry")}
        </Button>
      ) : (
        !loading &&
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
