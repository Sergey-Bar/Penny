/** Shared v3 page chrome for admin-only data screens (data, audit and future export pages). */
export function V3PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle ? <p className="max-w-3xl text-sm text-muted-foreground">{subtitle}</p> : null}
    </div>
  );
}

export function V3SetupNote({ title, text }: { title: string; text: string }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
        {text}
      </p>
    </div>
  );
}

export function V3AdminForbidden({
  eyebrow,
  title,
  hint,
}: {
  eyebrow: string;
  title: string;
  hint: string;
}) {
  return (
    <div
      className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-border bg-card p-6"
      role="alert"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">{eyebrow}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}
