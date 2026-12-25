/** Plain-text Beancount export (clean-room mapping of Penny rows). */
export interface BeancountTxn {
  id: number;
  date: string;
  description: string;
  memo?: string | null;
  chargedAmount: number;
  currency: string;
  kind: "expense" | "income" | "transfer";
  account: string;
  provider: string;
  category?: string | null;
  tags?: string[];
}

const escape = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, " ")
    .trim();

const accountPart = (value: string) =>
  value
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "unknown";

function accountOf(txn: BeancountTxn): string {
  if (txn.kind === "expense") return `Expenses:${accountPart(txn.category || "Uncategorized")}`;
  if (txn.kind === "income") return `Income:${accountPart(txn.category || "Income")}`;
  return "Equity:Transfers";
}

function fundingAccount(txn: BeancountTxn): string {
  const source = `${accountPart(txn.provider)}:${accountPart(txn.account)}`;
  return txn.chargedAmount < 0 ? `Assets:${source}` : `Assets:${source}`;
}

/** Renders completed, non-excluded transactions as balanced double-entry postings. */
export function toBeancount(transactions: BeancountTxn[]): string {
  const lines: string[] = ["; Penny Beancount export", 'option "operating_currency" "ILS"', ""];
  const accounts = new Set<string>(["Equity:Transfers"]);
  for (const txn of transactions) {
    accounts.add(fundingAccount(txn));
    accounts.add(accountOf(txn));
  }
  for (const account of [...accounts].sort()) lines.push(`1970-01-01 open ${account}`);
  lines.push("");
  for (const txn of transactions) {
    const amount = Math.abs(Number(txn.chargedAmount) || 0).toFixed(2);
    const currency = (txn.currency || "ILS").toUpperCase().replace(/[^A-Z]/g, "") || "ILS";
    const narration = escape(txn.description || "Transaction");
    const meta = [`id:${txn.id}`];
    if (txn.memo) meta.push(`memo:"${escape(txn.memo)}"`);
    const tags = (txn.tags ?? [])
      .map((tag) => escape(tag).replace(/[^A-Za-z0-9_-]/g, "-"))
      .filter(Boolean);
    lines.push(
      `${txn.date.slice(0, 10)} * ${tags.length ? tags.map((t) => `#${t}`).join(" ") + " " : ""}"${narration}" ${meta.join(" ")}`,
    );
    if (txn.chargedAmount <= 0) {
      lines.push(`  ${accountOf(txn)}  ${amount} ${currency}`);
      lines.push(`  ${fundingAccount(txn)}`);
    } else {
      lines.push(`  ${fundingAccount(txn)}  ${amount} ${currency}`);
      lines.push(`  ${accountOf(txn)}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
