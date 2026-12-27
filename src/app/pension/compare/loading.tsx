export default function PensionCompareLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6 lg:px-8" aria-busy="true">
      <div className="h-7 w-56 animate-pulse rounded bg-muted" />
      <div className="mt-4 h-24 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
