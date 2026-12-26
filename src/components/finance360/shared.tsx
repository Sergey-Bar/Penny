import Link from "next/link";
import type { Evidence, Localized } from "@penny/core/finance360";

export function SourceBadge({
  label,
  asOf,
  href,
}: {
  label: string;
  asOf?: string | null;
  href?: string | null;
}) {
  const content = (
    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
      {label}
      {asOf ? <span aria-hidden="true">· {asOf}</span> : null}
    </span>
  );
  return href ? (
    <Link href={href} className="underline decoration-dotted underline-offset-2">
      {content}
    </Link>
  ) : (
    content
  );
}

export function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  if (evidence.length === 0) return null;
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer select-none">
        Why? {evidence.length} evidence item(s)
      </summary>
      <ul className="mt-1 space-y-1">
        {evidence.map((entry, index) => (
          <li key={`${entry.kind}:${entry.label}:${index}`}>
            {entry.kind}: {entry.label}
            {entry.value != null ? ` = ${String(entry.value)}` : ""}
            {entry.source ? ` [${entry.source}]` : ""}
            {entry.asOf ? ` (${entry.asOf})` : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function MissingFactPrompt({ facts }: { facts: string[] }) {
  if (facts.length === 0) return null;
  return (
    <p className="text-xs text-amber-700 dark:text-amber-400">
      Missing facts: {facts.join(", ")}. Unknown is a valid answer.
    </p>
  );
}

export function CoverageMeter({
  covered,
  total,
  label,
}: {
  covered: number;
  total: number;
  label: string;
}) {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((covered / total) * 100))) : 0;
  return (
    <div aria-label={`${label}: ${pct}%`}>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span>{pct}%</span>
      </div>
      <div className="mt-1 h-2 w-full rounded-full bg-muted">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function RecommendationCard({
  title,
  why,
  nextAction,
  deepLink,
  source,
  asOf,
  evidence,
  missingFacts,
  estimate,
}: {
  title: string;
  why: string;
  nextAction: string;
  deepLink: string;
  source: string;
  asOf: string;
  evidence: Evidence[];
  missingFacts: string[];
  estimate?: { min: number | null; max: number | null; note?: string } | null;
}) {
  return (
    <article className="rounded-xl border border-border bg-card p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        <SourceBadge label={source} asOf={asOf} />
      </header>
      <p className="mt-1 text-sm text-muted-foreground">{why}</p>
      {estimate && (estimate.min != null || estimate.max != null) ? (
        <p className="mt-1 text-sm tabular-nums">
          {estimate.min != null ? `₪${Math.round(estimate.min)}` : "?"}–
          {estimate.max != null ? `₪${Math.round(estimate.max)}` : "?"}
          {estimate.note ? ` · ${estimate.note}` : ""}
        </p>
      ) : null}
      <MissingFactPrompt facts={missingFacts} />
      <EvidenceList evidence={evidence} />
      <Link className="mt-2 inline-block text-sm underline" href={deepLink}>
        {nextAction}
      </Link>
    </article>
  );
}

export function ReviewPackHeader({
  title,
  asOf,
  disclaimer,
}: {
  title: string;
  asOf: string;
  disclaimer: Localized;
}) {
  return (
    <header className="border-b border-border pb-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-xs text-muted-foreground">As of {asOf}</p>
      <p className="mt-2 text-xs text-muted-foreground">{disclaimer.en}</p>
    </header>
  );
}
