import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const SECTIONS = [
  "security",
  "data",
  "ai",
  "release",
  "sources",
  "sustainability",
  "support",
] as const;
const LINKS: Record<(typeof SECTIONS)[number], string> = {
  security: "/settings",
  data: "/settings/data",
  ai: "/settings/ai",
  release: "/help",
  sources: "/settings/bank",
  sustainability: "/help",
  support: "/help",
};

export default async function TrustPage() {
  const t = await getTranslations("trust");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <p className="rounded-2xl border border-border bg-card p-4 text-sm leading-6 text-muted-foreground">
          {t("intro")}
        </p>
        {SECTIONS.map((section) => (
          <section
            key={section}
            aria-labelledby={`trust-${section}`}
            className="rounded-2xl border border-border bg-card p-5"
          >
            <h2 id={`trust-${section}`} className="font-semibold text-strong">
              {t(`${section}_title`)}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{t(`${section}_body`)}</p>
            <Link
              href={LINKS[section]}
              className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-3`}
            >
              {t(`${section}_link`)}
            </Link>
          </section>
        ))}
        <p className="text-caption text-muted-foreground">{t("noClaims")}</p>
      </div>
    </AppShell>
  );
}
