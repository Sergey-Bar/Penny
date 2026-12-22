import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { CalendarView } from "@/components/calendar/calendar-view";
import { PlannedPage } from "@/components/planned/planned-page";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const t = await getTranslations("planned");
  if (tab === "calendar") {
    const calendar = await getTranslations("calendarPage");
    return (
      <AppShell>
        <PageHeader title={calendar("title")} meta={calendar("subtitle")} largeTitle={false} />
        <div className="mx-auto w-full max-w-[1920px] px-4 pb-8 pt-3 md:px-6 lg:px-8">
          <Link
            href="/planned"
            className="print-hidden mb-3 inline-block text-sm text-primary hover:underline"
          >
            ← {t("title")}
          </Link>
          <CalendarView />
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <PageHeader title={t("title")} largeTitle={false} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <PlannedPage />
      </div>
    </AppShell>
  );
}
