/**
 * OFX/QFX import. Penny exports OFX 2.1 (see ../ofx.ts); banks and card issuers send either the SGML
 * 1.x dialect (unclosed tags) or the XML 2.x one. Both put each movement in STMTTRN with the same
 * field names, so one tolerant reader handles both without a native dependency.
 */
import { parseAmount } from "@/lib/csv";
import { elements } from "@/lib/xlsx";

interface OfxTransaction {
  fitId: string | null;
  date: string;
  amount: number;
  currency: string;
  description: string;
  memo: string | null;
  type: string | null;
}

export interface OfxStatement {
  accountNumber: string | null;
  currency: string;
  transactions: OfxTransaction[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** XML 1.0 Char: a reference to anything else (surrogates, most controls, U+FFFE/FFFF) stays as written. */
const isXmlChar = (code: number) =>
  code === 0x9 ||
  code === 0xa ||
  code === 0xd ||
  (code >= 0x20 && code <= 0xd7ff) ||
  (code >= 0xe000 && code <= 0xfffd) ||
  (code >= 0x10000 && code <= 0x10ffff);

/** Both dialects escape text the XML way ("AT&amp;T", Penny's own export included); read it back once. */
const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, ref: string) => {
    const key = ref.toLowerCase();
    if (key.startsWith("#")) {
      const code = key[1] === "x" ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      return isXmlChar(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[key];
  });

/** FITID is an opaque key, not text: it stays raw so it matches rows imported before decoding. */
const tag = (block: string, name: string, raw = false): string | null => {
  const match = block.match(new RegExp(`<${name}>\\s*([^<\\r\\n]*)`, "i"));
  const value = match?.[1]?.trim() ?? "";
  return (raw ? value : decode(value).trim()) || null;
};

/** OFX dates: YYYYMMDD[HHMMSS[.sss]][zone]. Keep the calendar day the issuer wrote. */
export function ofxDate(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  if (!digits) return null;
  const year = Number(digits[1]);
  const month = Number(digits[2]);
  const day = Number(digits[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? `${digits[1]}-${digits[2]}-${digits[3]}`
    : null;
}

function amount(raw: string | null): number | null {
  return raw ? parseAmount(raw) : null;
}

export function parseOfx(content: string): OfxStatement {
  const text = content.replace(/^\uFEFF/, "");
  const currency = (tag(text, "CURDEF") ?? "ILS").toUpperCase();
  const accountNumber = tag(text, "ACCTID");
  const transactions: OfxTransaction[] = [];

  for (const match of elements(text, "STMTTRN")) {
    const block = match.inner ?? "";
    const date = ofxDate(tag(block, "DTPOSTED") ?? tag(block, "DTUSER"));
    const value = amount(tag(block, "TRNAMT"));
    if (!date || value == null) continue;
    const name = tag(block, "NAME");
    const memo = tag(block, "MEMO");
    const description = [name, memo && memo !== name ? memo : null]
      .filter((part): part is string => Boolean(part))
      .join(" · ");
    transactions.push({
      fitId: tag(block, "FITID", true),
      date,
      amount: value,
      currency,
      description: description || "OFX transaction",
      memo,
      type: tag(block, "TRNTYPE"),
    });
  }

  return { accountNumber, currency, transactions };
}
