"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Wallet } from "lucide-react";

export interface EmptyStateProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  /** "status" for an empty result, "alert" for a failure. */
  role?: "status" | "alert";
  className?: string;
}

/** One inline empty/failure block: title, optional hint, optional action, correct live role. */
export function EmptyState({
  title,
  description,
  action,
  icon,
  role = "status",
  className,
}: EmptyStateProps) {
  const id = useId();
  return (
    <div
      role={role}
      aria-labelledby={id}
      className={`flex flex-col items-center rounded-xl border border-dashed border-border px-5 py-8 text-center ${className ?? ""}`}
    >
      <span className="mb-3 text-muted-foreground" aria-hidden>
        {icon ?? <Wallet className="size-6" />}
      </span>
      <p id={id} className="text-sm font-medium">
        {title}
      </p>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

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
  stale = false,
  staleLabel,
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
        <EmptyState title={t("periodTitle")} description={t("periodHint")} className={className} />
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
