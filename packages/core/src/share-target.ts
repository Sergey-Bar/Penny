/**
 * Parse the text a phone shares to Penny. We only lift a description and an amount; the user
 * still chooses the account and confirms the transaction in the normal form.
 */
export interface SharedCharge {
  description: string;
  amount: string;
}

const AMOUNT = /(?:₪|ILS|NIS|ש["״']?ח)?\s*(\d{1,7}(?:[.,]\d{1,2})?)/;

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
  const amount = match ? match[1].replace(",", ".") : "";
  const description = (match ? cleaned.replace(match[0], " ") : cleaned)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return { description, amount };
}
