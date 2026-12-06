import { IL } from "./il-defaults";
import { monthDate } from "./dates";
import pack2027 from "./tax-packs/2027.json";

export type VatFrequency = "monthly" | "bi_monthly";

export interface TaxPack {
  year: number;
  checkedAt: string;
  status: "current" | "stale";
  vatRate: number;
  vatDueDay: number;
  creditPointMonthly: number;
  capitalGainsTax: number;
  sources: {
    vat: string;
    incomeTax: string;
    creditPoints: string;
  };
  notes: string[];
}

/**
 * A year without its own reviewed figures falls back to the newest reviewed pack instead of making
 * every 2027 document say "No year pack". The stale badge tells the user to check before filing.
 */
function stalePack(): TaxPack {
  const source = (index: number) => pack2027.sources[index]?.url ?? pack2027.sources[0]?.url ?? "";
  return {
    year: pack2027.year,
    checkedAt: pack2027.checkedAt,
    status: "stale",
    vatRate: pack2027.vatRate,
    vatDueDay: pack2027.vatDueDay,
    creditPointMonthly: pack2027.creditPointValue,
    capitalGainsTax: pack2027.capitalGainsTax,
    sources: {
      vat: source(0),
      incomeTax: source(1),
      // Credit-point values come from the Tax Authority, not the National Insurance page.
      creditPoints: source(0),
    },
    notes: pack2027.notes,
  };
}

/** The dated figures already used by the calculators, exposed with provenance for the calendar. */
export function getTaxPack(year: number = IL.year): TaxPack {
  if (year !== IL.year) return stalePack();
  return {
    year: IL.year,
    checkedAt: "2026-11",
    status: "current",
    vatRate: IL.vat.rate,
    vatDueDay: IL.vat.dueDay,
    creditPointMonthly: IL.creditPointMonthly,
    capitalGainsTax: IL.capitalGainsTax,
    sources: {
      vat: "https://www.gov.il/he/departments/israel_tax_authority",
      incomeTax: "https://www.gov.il/he/departments/israel_tax_authority",
      creditPoints: "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה",
    },
    notes: [
      "VAT 18% since 1 Jan 2025.",
      "Bimonthly VAT report is due by the 15th of the month after the period.",
      "Figures are for planning and review; they are not a filing or advice.",
    ],
  };
}

const nextMonth = (year: number, month1: number): { year: number; month1: number } =>
  month1 === 12 ? { year: year + 1, month1: 1 } : { year, month1: month1 + 1 };

/**
 * Due dates for one VAT year. Monthly filers pay the month after; bi-monthly filers pay
 * after each two-month period. The list includes the January date of the following year.
 */
export function vatDueDates(
  year: number,
  frequency: VatFrequency,
  dueDay: number = IL.vat.dueDay,
): string[] {
  const dates: string[] = [];
  if (frequency === "monthly") {
    for (let month = 1; month <= 12; month++) {
      const next = nextMonth(year, month);
      dates.push(monthDate(next.year, next.month1, dueDay));
    }
    return dates;
  }
  for (let month = 1; month <= 12; month += 2) {
    const next = nextMonth(year, month + 1);
    dates.push(monthDate(next.year, next.month1, dueDay));
  }
  return dates;
}
