/** Formats decimal money strings without floating-point arithmetic for totals or aggregation. */
export function parseDecimalAmount(value: string): {
  negative: boolean;
  whole: string;
  fraction: string;
} {
  const text = String(value ?? "").trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(text)) {
    return { negative: false, whole: "0", fraction: "00" };
  }
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole = "0", fractionRaw = ""] = unsigned.split(".");
  return {
    negative,
    whole: whole.replace(/^0+(?=\d)/, ""),
    fraction: (fractionRaw + "00").slice(0, 2),
  };
}

export function intlLocale(locale: string): string {
  const lower = (locale || "fr").toLowerCase();
  if (lower.startsWith("he")) return "he-IL";
  if (lower.startsWith("ru")) return "ru-RU";
  if (lower.startsWith("en")) return "en-US";
  return "fr-FR";
}

function localeSeparators(locale: string): { decimal: string; group: string } {
  const parts = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).formatToParts(1234.5);
  const decimal = parts.find((part) => part.type === "decimal")?.value ?? ".";
  const group = parts.find((part) => part.type === "group")?.value ?? ",";
  return { decimal, group };
}

function groupWhole(whole: string, group: string): string {
  const digits = whole.replace(/^0+(?=\d)/, "") || "0";
  let grouped = "";
  for (let index = 0; index < digits.length; index += 1) {
    if (index > 0 && (digits.length - index) % 3 === 0) grouped += group;
    grouped += digits[index];
  }
  return grouped;
}

/**
 * Formats a decimal string as a currency amount. Values above 2^53 stay exact because grouping is
 * applied to the literal digits and never through Number().
 */
export function formatDecimalMoney(amount: string, currency: string, locale = "fr-FR"): string {
  const { negative, whole, fraction } = parseDecimalAmount(amount);
  const nfLocale = intlLocale(locale);
  const { decimal, group } = localeSeparators(nfLocale);
  const symbolForm = new Intl.NumberFormat(nfLocale, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const parts = symbolForm.formatToParts(1234);
  const symbol = parts.find((part) => part.type === "currency")?.value ?? currency;
  const isPrefix = (() => {
    try {
      const formatted = new Intl.NumberFormat(nfLocale, {
        style: "currency",
        currency,
        currencyDisplay: "narrowSymbol",
      }).formatToParts(1234);
      const first = formatted[0]?.type;
      return first === "currency" || first === "minusSign";
    } catch {
      return true;
    }
  })();
  const optionalSpace = nfLocale.toLowerCase().startsWith("fr") ? "\u202f" : "";
  const number = `${groupWhole(whole, group)}${decimal}${fraction}`;
  const signed = negative ? `-${number}` : number;
  const withCurrency =
    currency === "ILS" && nfLocale.toLowerCase().startsWith("fr")
      ? `${signed}${optionalSpace}${symbol}`
      : isPrefix
        ? `${symbol}${optionalSpace}${signed}`
        : `${signed}${optionalSpace}${symbol}`;
  return currency === "ILS" && nfLocale.toLowerCase().startsWith("fr")
    ? withCurrency
    : negative && withCurrency.startsWith(symbol)
      ? `-${withCurrency.slice(symbol.length)}`
      : withCurrency;
}

/** Formats a 0..1 progress fraction. */
export function formatPercent(value: number, locale = "fr-FR"): string {
  if (!Number.isFinite(value)) return "—";
  const clamped = Math.max(0, Math.min(1, value));
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(clamped);
}

/** Short relative time for "data as of" and "last synced". */
export function formatRelativeTime(iso: string | null, now: number, locale = "fr-FR"): string {
  if (!iso) return "—";
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "—";
  const diffSeconds = Math.round((timestamp - now) / 1000);
  const formatter = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  const abs = Math.abs(diffSeconds);
  if (abs < 60) return formatter.format(diffSeconds, "second");
  if (abs < 3600) return formatter.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86400) return formatter.format(Math.round(diffSeconds / 3600), "hour");
  return formatter.format(Math.round(diffSeconds / 86400), "day");
}

export function formatDate(isoDate: string, locale = "fr-FR"): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  const date = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12)
    : new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
