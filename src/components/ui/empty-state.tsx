import type { ReactNode } from "react";

export interface EmptyStateProps {
  /** A small illustration or icon; decorative by default. */
  illustration?: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  /** The one next step. */
  action?: ReactNode;
  secondary?: ReactNode;
  /** Extra links or a privacy line under the actions. */
  footnote?: ReactNode;
  role?: "status" | "alert";
  className?: string;
}

/** The shared premium empty state: illustration, title, explanation and up to two actions. */
export function EmptyState({
  illustration,
  title,
  body,
  action,
  secondary,
  footnote,
  role = "status",
  className = "",
}: EmptyStateProps) {
  return (
    <section
      role={role}
      className={`flex flex-col items-center rounded-3xl border border-border bg-card px-6 py-10 text-center shadow-[0_1px_2px_rgb(20_18_43/0.04),0_18px_44px_-34px_rgb(20_18_43/0.45)] sm:px-10 sm:py-12 ${className}`}
    >
      {illustration && (
        <div aria-hidden className="mb-5 grid place-items-center">
          {illustration}
        </div>
      )}
      <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{title}</h2>
      {body && (
        <p className="mt-2 max-w-xl text-sm leading-6 text-pretty text-muted-foreground sm:text-base">
          {body}
        </p>
      )}
      {(action || secondary) && (
        <div className="mt-6 flex w-full flex-col items-center justify-center gap-2 sm:w-auto sm:flex-row">
          {action}
          {secondary}
        </div>
      )}
      {footnote && <div className="mt-4 text-footnote text-muted-foreground">{footnote}</div>}
    </section>
  );
}
