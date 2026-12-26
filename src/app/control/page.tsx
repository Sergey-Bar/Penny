import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { FinancialControl } from "@/components/control/financial-control";
import { Button } from "@/components/ui/button";

export default async function ControlPage() {
  const t = await getTranslations("moreHub");
  const tower = await getTranslations("controlTower");
  return (
    <AppShell>
      <PageHeader
        title={t("control_title")}
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            role="link"
            render={<Link href="/control/tower" />}
          >
            {tower("title")}
          </Button>
        }
      />
      <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8">
        <FinancialControl />
      </div>
    </AppShell>
  );
}
