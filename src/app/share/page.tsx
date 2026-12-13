import { getTranslations } from "next-intl/server";
import { ManualTransactionForm } from "@/components/v3/manual-transaction";
import { parseSharedCharge } from "@/lib/share-target";

export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; text?: string; url?: string }>;
}) {
  const params = await searchParams;
  const shared = parseSharedCharge(params);
  const t = await getTranslations("manualTxn");
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("shareTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("shareLead")}</p>
      </div>
      <ManualTransactionForm
        initialDescription={shared.description}
        initialAmount={shared.amount}
      />
    </div>
  );
}
