import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import {
  ALIYAH_RIGHTS,
  BEREAVEMENT_RIGHTS,
  CONSUMER_RIGHTS,
  EDUCATION_RIGHTS,
  EMPLOYMENT_RIGHTS,
  FAMILY_RIGHTS,
  HEALTH_RIGHTS,
  PROPERTY_RIGHTS,
  WORK_RIGHTS,
} from "@/lib/consumer-rights";

export default async function RightsPage() {
  const t = await getTranslations("consumerRights");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("hint")} />
      <div className="mx-auto w-full max-w-4xl space-y-4 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <div className="grid gap-3 sm:grid-cols-2">
          {CONSUMER_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h2 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("bereavementTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {BEREAVEMENT_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("aliyahTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {ALIYAH_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("familyTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {FAMILY_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("educationTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {EDUCATION_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("employmentTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {EMPLOYMENT_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("healthTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {HEALTH_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("propertyTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {PROPERTY_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <h2 className="pt-2 text-lg font-semibold text-strong">{t("workTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {WORK_RIGHTS.map((row) => (
            <section
              key={row.key}
              aria-labelledby={`right-${row.key}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <h3 id={`right-${row.key}`} className="font-semibold text-strong">
                {t(`rows.${row.key}.title`)}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`rows.${row.key}.body`)}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                {row.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t(`links.${link.key}`)}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <p className="text-caption text-muted-foreground">{t("disclaimer")}</p>
      </div>
    </AppShell>
  );
}
