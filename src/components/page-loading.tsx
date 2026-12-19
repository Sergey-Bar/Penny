import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Instant feedback while a busy page renders on the server. Used per route, not at the app root: a
 * root loading.tsx would stream every page, turning the old-URL redirects (e2e/redirects.spec.ts)
 * from HTTP 307 into client-side ones.
 */
export async function PageLoading() {
  const t = await getTranslations("dataState");
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t("loading")}
      className="mx-auto w-full max-w-[1920px] space-y-4 px-4 pb-8 pt-3 md:px-6 lg:px-8"
    >
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
