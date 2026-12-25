import { decodeStatementText, parseCsv, sniffFileKind } from "@/lib/csv";
import { IMPORT_LIMITS, IMPORT_WARN_ROWS, type ImportReason } from "@/lib/import/types";
import { elements, readXlsxWorkbook } from "@/lib/xlsx";
import { decodeNumericEntity } from "./entities";
import { parseOfx } from "./ofx";
import { parseQif } from "./qif";

type SourceFormat = "csv" | "xlsx" | "html" | "text";

interface ReadSheet {
  name: string;
  hidden: boolean;
  rows: string[][];
}

export interface ReadResult {
  format: SourceFormat;
  sheets: ReadSheet[];
  /** Mac Excel 1904 workbook, for date serials. */
  date1904: boolean;
  encoding: "utf8" | "utf16" | "win1255" | "ascii";
  warnings: ImportReason[];
}

export class ImportReadError extends Error {
  constructor(
    readonly code:
      | "tooLarge"
      | "unsupportedFormat"
      | "xlsBinary"
      | "pdfNeedsAI"
      | "zipBomb"
      | "xmlInvalid"
      | "noRows",
    message: string = code,
  ) {
    super(message);
    this.name = "ImportReadError";
  }
}

/** A hostile cell cannot ask the expander to allocate millions of columns. */
const MAX_HTML_SPAN = 1000;
const spanValue = (attrs: string, name: "colspan" | "rowspan"): number => {
  const raw = new RegExp(`\\b${name}\\s*=\\s*"?([^"\\s>]+)`, "i").exec(attrs)?.[1];
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.min(MAX_HTML_SPAN, Math.max(1, Math.trunc(parsed))) : 1;
};

/** Real tables only. HTML from a bank is flat; rowspan and colspan are expanded like Excel. */
export function parseHtmlTableAdvanced(html: string): string[][] {
  const text = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/&(nbsp|amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/gi, (whole, e: string) => {
        const key = e.toLowerCase();
        if (key[0] === "#") {
          const code = key[1] === "x" ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
          return decodeNumericEntity(whole, code);
        }
        return ({ nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"' } as Record<string, string>)[
          key
        ];
      })
      .replace(/\s+/g, " ")
      .trim();

  const tables = [...elements(html, "table")].map((table) => table.inner ?? "");
  if (tables.length === 0) return [];
  const biggest = tables.sort((a, b) => b.length - a.length)[0];
  const rows: string[][] = [];
  const pending = new Map<number, { value: string; left: number }>();
  for (const tr of elements(biggest, "tr")) {
    const row: string[] = [];
    let column = 0;
    const put = (value: string) => {
      // A cell carried down by an earlier rowspan occupies its column first.
      while (pending.has(column)) {
        const carry = pending.get(column)!;
        row[column] = carry.value;
        carry.left -= 1;
        if (carry.left <= 0) pending.delete(column);
        column++;
      }
      row[column] = value;
      column++;
    };
    for (const cell of (tr.inner ?? "").matchAll(/<t([dh])\b([^>]*)>([\s\S]*?)<\/t\1>/gi)) {
      const attrs = cell[2];
      const value = text(cell[3]);
      const colspan = spanValue(attrs, "colspan");
      const rowspan = spanValue(attrs, "rowspan");
      for (let k = 0; k < colspan; k++) {
        put(k === 0 ? value : "");
        if (rowspan > 1)
          pending.set(column - 1, { value: k === 0 ? value : "", left: rowspan - 1 });
      }
    }
    // Trailing carry-over cells.
    while (pending.has(column)) {
      const carry = pending.get(column)!;
      row[column] = carry.value;
      carry.left -= 1;
      if (carry.left <= 0) pending.delete(column);
      column++;
    }
    if (row.some((c) => c)) rows.push(row);
  }
  return rows;
}

function detectEncoding(bytes: Uint8Array): ReadResult["encoding"] {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf16";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf16";
  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  let high = 0;
  for (let i = 1; i < sample.length; i += 2) if (sample[i] === 0 || sample[i] < 0x09) high++;
  if (sample.length > 1 && high / Math.max(1, Math.floor(sample.length / 2)) > 0.6) return "utf16";
  const utf8 = new TextDecoder("utf-8").decode(sample);
  if (utf8.includes("\uFFFD")) return "win1255";
  return "utf8";
}

/** Strip Excel's "sep=;" hint line before parsing; it is not a data row. */
function stripSeparatorHint(text: string): string {
  const lines = text.split(/\r?\n/);
  const first = lines.findIndex((line) => line.trim() !== "");
  if (first >= 0 && /^sep=.$/i.test(lines[first].trim())) lines.splice(first, 1);
  return lines.join("\n");
}

function rowCount(sheets: ReadSheet[]): number {
  return sheets.reduce((sum, sheet) => sum + sheet.rows.length, 0);
}

/**
 * Convert an array of JSON objects (a scraper or app export) into table rows. The union of keys
 * becomes the header; scalar values become text; `installments: {number,total}` becomes the two
 * columns the mapping panel understands. Returns null when the JSON is not an array of objects.
 */
export function jsonRecordsToRows(value: unknown): string[][] | null {
  let records: unknown = value;
  if (records && typeof records === "object" && !Array.isArray(records)) {
    const container = records as { transactions?: unknown };
    if (Array.isArray(container.transactions)) records = container.transactions;
  }
  if (!Array.isArray(records) || records.length === 0) return null;
  if (!records.every((row) => row && typeof row === "object" && !Array.isArray(row))) return null;
  const headers: string[] = [];
  const seen = new Set<string>();
  const addHeader = (name: string) => {
    if (seen.has(name) || headers.length >= 200) return;
    seen.add(name);
    headers.push(name);
  };
  const cells: Record<string, string>[] = [];
  for (const record of records as Record<string, unknown>[]) {
    const out: Record<string, string> = Object.create(null);
    for (const [key, raw] of Object.entries(record)) {
      if (key === "installments" && raw && typeof raw === "object" && !Array.isArray(raw)) {
        const installment = raw as { number?: unknown; total?: unknown };
        const part = (value: unknown) =>
          typeof value === "number"
            ? value
            : typeof value === "string" && value.trim() !== ""
              ? Number(value)
              : Number.NaN;
        const number = part(installment.number);
        const total = part(installment.total);
        if (
          Number.isFinite(number) &&
          Number.isFinite(total) &&
          number >= 1 &&
          total >= 1 &&
          Number.isInteger(number) &&
          Number.isInteger(total)
        ) {
          addHeader("Installment Number");
          addHeader("Installments");
          out["Installment Number"] = String(number);
          out["Installments"] = String(total);
          continue;
        }
      }
      addHeader(key);
      if (raw === null || raw === undefined) out[key] = "";
      else if (typeof raw === "object") out[key] = JSON.stringify(raw);
      else out[key] = String(raw);
    }
    cells.push(out);
  }
  return [headers, ...cells.map((row) => headers.map((header) => row[header] ?? ""))];
}

/**
 * File bytes -> sheets of text rows. The browser runs this in a Worker; the server runs the same
 * function for pending folder files. No network, no AI, and a clear error code for formats that
 * need a conversion step (BIFF .xls, scanned PDF).
 */
export async function readImportSource(input: {
  bytes: Uint8Array;
  name: string;
}): Promise<ReadResult> {
  const bytes = input.bytes;
  if (bytes.length === 0) throw new ImportReadError("noRows", "empty file");
  if (bytes.length > IMPORT_LIMITS.maxFileBytes) throw new ImportReadError("tooLarge");

  const kind = sniffFileKind(bytes);
  if (kind === "xlsx") {
    try {
      const workbook = await readXlsxWorkbook(bytes);
      const sheets = workbook.sheets.map((sheet) => ({
        name: sheet.name,
        hidden: sheet.hidden,
        rows: sheet.rows,
      }));
      return {
        format: "xlsx",
        sheets,
        date1904: workbook.date1904,
        encoding: "utf8",
        warnings: rowCount(sheets) > IMPORT_WARN_ROWS ? [{ code: "tooManyRows" }] : [],
      };
    } catch (error) {
      if (error instanceof Error && error.message === "zipBomb")
        throw new ImportReadError("zipBomb");
      throw new ImportReadError("xmlInvalid", "invalid workbook");
    }
  }
  if (kind === "pdf") throw new ImportReadError("pdfNeedsAI");

  const encoding = detectEncoding(bytes);
  const raw = decodeStatementText(bytes);
  const text = stripSeparatorHint(raw);
  const warnings: ImportReason[] = [];
  if (encoding === "win1255" || encoding === "utf16") warnings.push({ code: "encodingFallback" });

  if (/<OFX|<ofx/i.test(text)) {
    const ofx = parseOfx(text);
    if (ofx.transactions.length > 0) {
      const rows = [
        ["Date", "Description", "Amount", "Currency", "Identifier"],
        ...ofx.transactions.map((txn) => [
          txn.date,
          txn.description,
          String(txn.amount),
          txn.currency,
          txn.fitId ?? "",
        ]),
      ];
      return {
        format: "csv",
        sheets: [{ name: input.name, hidden: false, rows }],
        date1904: false,
        encoding,
        warnings,
      };
    }
  }

  if (/^!Type:/im.test(text)) {
    const qif = parseQif(text);
    if (qif.length > 0) {
      return {
        format: "csv",
        sheets: [
          {
            name: input.name,
            hidden: false,
            rows: [
              ["Date", "Description", "Amount", "Memo", "Category"],
              ...qif.map((txn) => [
                txn.date,
                txn.payee,
                String(txn.amount),
                txn.memo ?? "",
                txn.category ?? "",
              ]),
            ],
          },
        ],
        date1904: false,
        encoding,
        warnings,
      };
    }
  }

  const trimmed = text.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const rows = jsonRecordsToRows(JSON.parse(trimmed));
      if (rows && rows.length > 1) {
        return {
          format: "csv",
          sheets: [{ name: input.name, hidden: false, rows }],
          date1904: false,
          encoding,
          warnings,
        };
      }
    } catch {
      // Not JSON after all; fall through to the CSV reader.
    }
  }

  if (/<table/i.test(text)) {
    const rows = parseHtmlTableAdvanced(text);
    if (rows.length === 0) throw new ImportReadError("noRows");
    const sheets = [{ name: input.name, hidden: false, rows }];
    return { format: "html", sheets, date1904: false, encoding, warnings };
  }

  if (kind === "xls" || /\.xls$/i.test(input.name)) throw new ImportReadError("xlsBinary");

  const rows = parseCsv(text);
  if (rows.length === 0) throw new ImportReadError("noRows");
  const sheets = [{ name: input.name, hidden: false, rows }];
  return { format: "csv", sheets, date1904: false, encoding, warnings };
}

/** Choose a sheet (or all visible sheets) from a read result. */
export function selectSheets(
  result: ReadResult,
  sheetName?: string | null,
): { name: string; rows: string[][] }[] {
  if (sheetName) {
    const match = result.sheets.find((s) => s.name === sheetName);
    return match ? [{ name: match.name, rows: match.rows }] : [];
  }
  const visible = result.sheets.filter((s) => !s.hidden);
  return (visible.length > 0 ? visible : result.sheets).map((s) => ({
    name: s.name,
    rows: s.rows,
  }));
}
