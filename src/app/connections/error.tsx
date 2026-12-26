"use client";

export default function ConnectionsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6 lg:px-8" role="alert">
      <h1 className="text-xl font-semibold">Connections could not be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Check that PostgreSQL is running and that the app is signed in, then try again.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-3 rounded-lg border border-border px-3 py-1.5 text-sm"
      >
        Try again
      </button>
    </div>
  );
}
