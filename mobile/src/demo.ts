import type { CompanionSnapshot } from "@penny/contracts";
import { companionSnapshotSchema } from "@penny/contracts";

const emptyAlerts = {
  byKind: {
    budget: 0,
    goals: 1,
    duplicates: 0,
    missing_connection: 0,
    stale_balance: 0,
    refunds: 0,
    card_settlement: 0,
    price: 0,
    other: 0,
  },
  bySeverity: { info: 0, warning: 1, critical: 0 },
};

/** Static local sample used only in the explicit Demo mode (store review and screenshots). */
export const DEMO_SNAPSHOT: CompanionSnapshot = companionSnapshotSchema.parse({
  schemaVersion: 1,
  revision: "d".repeat(32),
  generatedAt: "2026-12-22T09:00:00.000Z",
  dataAsOf: "2026-12-22",
  sync: { state: "ok", lastSuccessAt: "2026-12-22T08:58:00.000Z" },
  currencyView: {
    baseCurrency: "ILS",
    netWorth: { amount: "184250.40", currency: "ILS" },
    byCurrency: [
      { amount: "184250.40", currency: "ILS" },
      { amount: "4200.00", currency: "USD" },
    ],
  },
  month: {
    from: "2026-12-01",
    to: "2026-12-22",
    income: "21500.00",
    expense: "12480.35",
    net: "9019.65",
    budget: { total: "14000.00", remaining: "1519.65" },
  },
  goals: { count: 2, saved: "31000.00", target: "90000.00" },
  alerts: emptyAlerts,
});

export function isDemoModeEnabled(value: string | null | undefined): boolean {
  return value === "1";
}
