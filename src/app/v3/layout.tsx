import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { OfflineQueueStatus } from "@/components/v3/offline-queue-status";

export default async function V3Layout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("v3");
  const links = [
    ["/v3", t("today")],
    ["/v3/money", t("money")],
    ["/v3/recap", t("recap")],
    ["/v3/planned", t("planned")],
    ["/v3/rules", t("rules")],
    ["/v3/categories", t("categories")],
    ["/v3/plan", t("plan")],
    ["/v3/planning", t("planning")],
    ["/v3/wealth", t("wealth")],
    ["/v3/obligations", t("obligations")],
    ["/v3/household", t("household")],
    ["/v3/pip", t("pip")],
    ["/v3/sync", t("sync")],
    ["/v3/data", t("data")],
  ] as const;
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-8">
          <Link href="/v3" className="text-lg font-semibold tracking-tight">
            Penny <span className="text-primary">v3</span>
          </Link>
          <nav aria-label={t("title")} className="flex flex-wrap gap-1 text-sm">
            {links.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="rounded-full px-3 py-2 text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2 text-sm">
            <OfflineQueueStatus />
            <Link
              href="/settings"
              className="rounded-full px-3 py-2 text-muted-foreground hover:bg-hover"
            >
              {t("settings")}
            </Link>
            <Link href="/" className="rounded-full px-3 py-2 text-muted-foreground hover:bg-hover">
              {t("backToV2")}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">{children}</main>
      <InstallPrompt />
    </div>
  );
}
