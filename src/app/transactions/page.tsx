import { AppShell } from "@/components/layout/app-shell";
import { TransactionsPage } from "@/components/transactions/transactions-page";
import { requireOnboardingComplete } from "@/server/lib/active-workspace";

export const dynamic = "force-dynamic";

export default async function Transactions() {
  await requireOnboardingComplete();
  return (
    <AppShell>
      <TransactionsPage />
    </AppShell>
  );
}
