"use client";

export default function PensionCompareError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6 lg:px-8" role="alert">
      <h1 className="text-xl font-semibold">Pension comparison could not be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        You can still open mygemel directly; Penny does not rank or sell funds.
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
