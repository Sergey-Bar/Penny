import { addDays, israelToday } from "@penny/core/dates";
import { getBaseCurrency, getCurrencyUsage } from "@penny/db";
import { dailyRates } from "@/server/insights/fx-rates";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

/**
 * Currencies in use, priced in the selected base (default ILS). `rate` is base per one unit;
 * `baseRate` is ILS per one base unit. A missing market rate stays null.
 */
export const GET = defineRoute({
  route: "v3/currencies",
  method: "GET",
  handler: async ({ client, workspace }) => {
    const workspaceId = workspace.workspaceId;
    const [usage, base] = await Promise.all([
      getCurrencyUsage(client, workspaceId),
      getBaseCurrency(client),
    ]);
    const today = israelToday();
    const rates = await dailyRates(
      [...new Set([...usage.map((row) => row.currency), base])],
      today,
    );
    const baseCloses = base === "ILS" ? [] : (rates[base] ?? []);
    const baseClose = base === "ILS" ? 1 : (baseCloses.at(-1)?.close ?? null);
    const monthAgo = addDays(today, -30);
    const currencies = usage.map((row) => {
      const closes = rates[row.currency] ?? [];
      const last = closes.at(-1) ?? null;
      const before = [...closes].reverse().find((close) => close.date <= monthAgo) ?? null;
      const ilsRate = row.currency === "ILS" ? 1 : (last?.close ?? null);
      return {
        ...row,
        rate: ilsRate != null && baseClose != null && baseClose > 0 ? ilsRate / baseClose : null,
        asOf: last?.date ?? null,
        change30d: last && before ? (last.close - before.close) / before.close : null,
      };
    });
    return {
      base,
      baseRate: baseClose,
      baseAsOf: base === "ILS" ? today : (baseCloses.at(-1)?.date ?? null),
      currencies,
    };
  },
});
