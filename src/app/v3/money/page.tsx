import { getTranslations } from "next-intl/server";
import { ControlTower } from "@/components/control/control-tower";
import { ManualTransactionForm } from "@/components/v3/manual-transaction";

export const dynamic = "force-dynamic";

export default async function V3MoneyPage() {
  const t = await getTranslations("v3");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("money")}</h1>
      <ManualTransactionForm />
      <ControlTower source="v3" />
    </div>
  );
}
