/**
 * Parse the text a phone shares to Penny. We only lift a description and an amount; the user
 * still chooses the account and confirms the transaction in the normal form.
 */
export interface SharedCharge {
  description: string;
  amount: string;
}

const AMOUNT =
  /(?:₪|ILS|NIS|ש["״']?ח)?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{1,7}(?:[.,]\d{1,2})?)/;

function normalizeAmount(raw: string): string {
  const lastSeparator = Math.max(raw.lastIndexOf("."), raw.lastIndexOf(","));
  if (lastSeparator === -1) return raw;
  const tail = raw.slice(lastSeparator + 1);
  if (/^\d{1,2}$/.test(tail)) {
    return `${raw.slice(0, lastSeparator).replace(/[.,]/g, "")}.${tail}`;
  }
  return raw.replace(/[.,]/g, "");
}

export function parseSharedCharge(input: {
  title?: string;
  text?: string;
  url?: string;
}): SharedCharge {
  const title = (input.title ?? "").trim();
  const text = (input.text ?? "").trim();
  const joined = title && text && !text.includes(title) ? `${title} ${text}` : text || title;
  const cleaned = joined
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return { description: "", amount: "" };
  const match = cleaned.match(AMOUNT);
  const amount = match ? normalizeAmount(match[1]) : "";
  const description = (match ? cleaned.replace(match[0], " ") : cleaned)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return { description, amount };
}
