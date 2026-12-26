import Link from "next/link";
import {
  Baby,
  BriefcaseBusiness,
  ChevronLeft,
  GraduationCap,
  HeartPulse,
  House,
  Plane,
  ReceiptText,
  ScrollText,
  ShoppingBag,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Fold, FoldList } from "@/components/ui/fold";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { RightsPanel } from "@/server/v3/finance360/panels";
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

const SECTIONS = [
  { title: "consumerTitle", rows: CONSUMER_RIGHTS, Icon: ShoppingBag },
  { title: "bereavementTitle", rows: BEREAVEMENT_RIGHTS, Icon: ScrollText },
  { title: "aliyahTitle", rows: ALIYAH_RIGHTS, Icon: Plane },
  { title: "familyTitle", rows: FAMILY_RIGHTS, Icon: Baby },
  { title: "educationTitle", rows: EDUCATION_RIGHTS, Icon: GraduationCap },
  { title: "employmentTitle", rows: EMPLOYMENT_RIGHTS, Icon: BriefcaseBusiness },
  { title: "healthTitle", rows: HEALTH_RIGHTS, Icon: HeartPulse },
  { title: "propertyTitle", rows: PROPERTY_RIGHTS, Icon: House },
  { title: "workTitle", rows: WORK_RIGHTS, Icon: ReceiptText },
] as const;

export default async function RightsPage() {
  const t = await getTranslations("consumerRights");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("hint")} />
      <div className="mx-auto w-full max-w-5xl space-y-4 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <RightsPanel />
        {/* Eight areas of life; only the one that fits is opened. */}
        <FoldList>
          {SECTIONS.map(({ title, rows, Icon }) => (
            <Fold key={title} title={t(title)} Icon={Icon}>
              <div className="divide-y divide-border/60">
                {rows.map((row) => (
                  <section key={row.key} aria-labelledby={`right-${row.key}`}>
                    <Link
                      href={row.links[0].href}
                      className="group flex items-center gap-4 py-4 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="min-w-0 flex-1">
                        <h3 id={`right-${row.key}`} className="font-medium text-strong">
                          {t(`rows.${row.key}.title`)}
                        </h3>
                        <span className="mt-1 block max-w-prose text-sm text-pretty text-muted-foreground">
                          {t(`rows.${row.key}.body`)}
                        </span>
                      </span>
                      <span className="shrink-0 text-footnote font-medium text-primary group-hover:underline max-sm:hidden">
                        {t(`links.${row.links[0].key}`)}
                      </span>
                      <ChevronLeft
                        className="size-4 shrink-0 text-muted-foreground ltr:rotate-180"
                        aria-hidden
                      />
                    </Link>
                  </section>
                ))}
              </div>
            </Fold>
          ))}
        </FoldList>
        <p className="px-2 text-caption text-muted-foreground">{t("disclaimer")}</p>
      </div>
    </AppShell>
  );
}
