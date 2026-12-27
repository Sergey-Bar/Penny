export default function ConnectionsLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6 lg:px-8" aria-busy="true">
      <div className="h-7 w-48 animate-pulse rounded bg-muted" />
      <div className="mt-4 space-y-2">
        <div className="h-16 animate-pulse rounded-2xl bg-muted" />
        <div className="h-16 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
