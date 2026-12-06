import "server-only";

import { fetchExternal } from "@/server/lib/fetch-external";
import { utcDay } from "@/server/lib/date-utils";
import type { DailyRates } from "@/lib/fx-markup";
import { isDemoMode } from "@/server/demo/mode";

// shortcut: in-memory, per process, refreshed once a day; move to quotes_cache if restarts make it refetch too often.
const cache = new Map<string, { day: string; closes: DailyRates[string] }>();

async function fetchDaily(currency: string) {
  const res = await fetchExternal(
    `https://query1.finance.yahoo.com/v8/finance/chart/${currency}ILS=X?range=1y&interval=1d`,
    { headers: { "User-Agent": "Mozilla/5.0" } },
    5000,
  );
  if (!res.ok) throw new Error(`Yahoo ${res.status}`);
  const r = (await res.json())?.chart?.result?.[0];
  const stamps: number[] = r?.timestamp ?? [];
  const closes: (number | null)[] = r?.indicators?.quote?.[0]?.close ?? [];
  const offset: number = r?.meta?.gmtoffset ?? 0;
  // Bars are stamped at the market's local open, so shift by its offset before taking the calendar day.
  return stamps
    .map((ts, i) => ({
      date: utcDay(new Date((ts + offset) * 1000)),
      close: closes[i] ?? 0,
    }))
    .filter((c) => c.close > 0);
}

/** Daily market closes in shekels for each currency; a currency that fails to load is left out. */
export async function dailyRates(currencies: string[], today: string): Promise<DailyRates> {
  const out: DailyRates = {};
  // The demo is offline: rates are left empty rather than asking Yahoo.
  if (isDemoMode()) return out;
  await Promise.all(
    currencies
      .filter((c) => /^[A-Z]{3}$/.test(c) && c !== "ILS")
      .map(async (c) => {
        const hit = cache.get(c);
        if (hit?.day === today) return void (out[c] = hit.closes);
        // Cache only a successful read: a failed provider must be retried on the next request, not silenced for the day.
        const closes = await fetchDaily(c).catch(() => null);
        if (closes?.length) cache.set(c, { day: today, closes });
        out[c] = closes ?? hit?.closes ?? [];
      }),
  );
  return out;
}
