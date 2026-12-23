import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { ManualTransactionForm } from "@/components/v3/manual-transaction";
import { parseSharedCharge } from "@/lib/share-target";
import { v3Database } from "@/server/v3/db";

export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; text?: string; url?: string }>;
}) {
  const { description, amount } = parseSharedCharge(await searchParams);
  // Without PostgreSQL the transaction goes to the local ledger, through its own add form.
  if (!v3Database())
    redirect(`/transactions?${new URLSearchParams({ add: "1", description, amount })}`);
  const t = await getTranslations("manualTxn");
  return (
    <AppShell>
      <PageHeader title={t("shareTitle")} meta={t("shareLead")} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <ManualTransactionForm initialDescription={description} initialAmount={amount} />
      </div>
    </AppShell>
  );
}
