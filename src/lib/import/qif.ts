/**
 * QIF (Quicken / MS Money) is a line-oriented format: a record starts with a two-character code.
 * D dates are DD/MM/YYYY or MM/DD/YYYY depending on the source locale. The whole file decides the
 * order (a value above 12 proves it), then the robust parser accepts one- or two-digit parts.
 * Quicken writes years from 2000 on after an apostrophe and pads one-digit parts with a space
 * ("12/31'24", "1/ 5'25"), so those are read as plain "/" dates.
 */
import { detectImportDateOrder } from "./detect";
import { parseImportDateRobust } from "./normalize";

const qifDate = (value: string) =>
  value
    .trim()
    .replace(/([./'-])\s+/g, "$1")
    .replace(/'/g, "/");

export interface QifTransaction {
  date: string;
  amount: number;
  payee: string;
  memo: string | null;
  category: string | null;
  cleared: string | null;
}

export function parseQif(content: string): QifTransaction[] {
  const transactions: QifTransaction[] = [];
  let current: Partial<QifTransaction> | null = null;
  const flush = () => {
    if (current?.date && current.amount != null && current.payee)
      transactions.push({
        date: current.date,
        amount: current.amount,
        payee: current.payee,
        memo: current.memo ?? null,
        category: current.category ?? null,
        cleared: current.cleared ?? null,
      });
    current = null;
  };
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  // The date order is a property of the file, so collect every D value before parsing records.
  const dateOrder = detectImportDateOrder(
    lines
      .map((line) => line.trim())
      .filter((line) => line[0] === "D")
      .map((line) => qifDate(line.slice(1))),
  );
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("^")) {
      flush();
      continue;
    }
    const code = line[0];
    const value = line.slice(1).trim();
    if (code === "D") {
      const date = parseImportDateRobust(qifDate(value), { order: dateOrder });
      if (!current) current = {};
      if (date) current.date = date;
    } else if (code === "T") {
      const cleaned = value.replace(/[,$]/g, "");
      const amount = cleaned === "" ? Number.NaN : Number(cleaned);
      if (!current) current = {};
      if (Number.isFinite(amount)) current.amount = amount;
    } else if (code === "P") {
      if (!current) current = {};
      current.payee = value;
    } else if (code === "M") {
      if (!current) current = {};
      current.memo = value;
    } else if (code === "L") {
      if (!current) current = {};
      current.category = value;
    } else if (code === "C") {
      if (!current) current = {};
      current.cleared = value;
    }
  }
  flush();
  return transactions;
}
