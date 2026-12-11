import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { statementRows } from "@/lib/file-import";
import { parseOfx } from "@/lib/import/ofx";
import { parseQif } from "@/lib/import/qif";
import manifest from "./fixtures/import-corpus/cases.json";

const DIR = path.resolve(process.cwd(), "tests", "fixtures", "import-corpus");
const enc = new TextEncoder();

interface Case {
  id: string;
  format: string;
  file?: string;
  kind: "statement" | "ofx" | "qif" | "xlsx";
  source?: "bank" | "card";
  rows: number;
  table?: string[][];
  first: { date: string; amount: number };
}

/** A stored-only zip is enough for the reader: it never needs the compression path here. */
function zipStore(files: Record<string, string>): Uint8Array {
  const locals: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = enc.encode(text);
    const n = enc.encode(name);
    const local = new Uint8Array(30 + n.length + raw.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(18, raw.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    local.set(raw, 30 + n.length);
    locals.push(local);

    const cd = new Uint8Array(46 + n.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(20, raw.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    cd.set(n, 46);
    central.push(cd);
    offset += local.length;
  }
  const centralSize = central.reduce((sum, row) => sum + row.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + 22);
  let at = 0;
  for (const row of locals) {
    out.set(row, at);
    at += row.length;
  }
  for (const row of central) {
    out.set(row, at);
    at += row.length;
  }
  out.set(end, at);
  return out;
}

function xlsxBytes(table: string[][]): Uint8Array {
  const cell = (value: string, row: number, column: number) =>
    `<c r="${String.fromCharCode(65 + column)}${row + 1}" t="inlineStr"><is><t>${value}</t></is></c>`;
  const sheet = table
    .map(
      (row, index) =>
        `<row r="${index + 1}">${row.map((value, column) => cell(value, index, column)).join("")}</row>`,
    )
    .join("");
  return zipStore({
    "xl/workbook.xml":
      '<workbook><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${sheet}</sheetData></worksheet>`,
  });
}

async function parseCase(entry: Case): Promise<{ rows: unknown[]; source?: string }> {
  if (entry.kind === "xlsx") {
    const parsed = await statementRows(xlsxBytes(entry.table ?? []), "corpus.xlsx");
    return { rows: parsed.rows, source: parsed.source };
  }
  const bytes = new Uint8Array(fs.readFileSync(path.join(DIR, entry.file!)));
  if (entry.kind === "ofx") {
    return { rows: parseOfx(new TextDecoder().decode(bytes)).transactions };
  }
  if (entry.kind === "qif") {
    return { rows: parseQif(new TextDecoder().decode(bytes)) };
  }
  const parsed = await statementRows(bytes, entry.file!);
  return { rows: parsed.rows, source: parsed.source };
}

describe("import corpus (IN-04)", () => {
  for (const entry of manifest.cases as Case[]) {
    it(`${entry.format} · ${entry.id}`, async () => {
      const parsed = await parseCase(entry);
      expect(parsed.rows, "row count").toHaveLength(entry.rows);
      if (entry.source) expect(parsed.source).toBe(entry.source);
      const first = parsed.rows[0] as { date: string; amount: number };
      expect(first.date).toBe(entry.first.date);
      expect(first.amount).toBeCloseTo(entry.first.amount, 2);
    });
  }

  it("declares every supported format", () => {
    const formats = new Set(manifest.cases.map((entry) => entry.format));
    expect([...manifest.formats].sort()).toEqual([...formats].sort());
  });
});
