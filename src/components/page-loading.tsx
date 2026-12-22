import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Instant feedback while a busy page renders on the server. Used per route, not at the app root: a
 * root loading.tsx would stream every page, turning the old-URL redirects (e2e/redirects.spec.ts)
 * from HTTP 307 into client-side ones.
 */
export async function PageLoading() {
  const t = await getTranslations("dataState");
  return (
    // The real title and tabs, so they never blink; under them the shape most pages have: a figure, then a list.
    <>
      <PageHeader title="" />
      <div
        role="status"
        aria-busy="true"
        aria-label={t("loading")}
        className="mx-auto w-full max-w-5xl space-y-4 px-4 pb-8 pt-3 md:px-6 lg:px-8"
      >
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    </>
  );
}
