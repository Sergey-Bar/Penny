import { describe, expect, it } from "vitest";
import { findImportHeaderRow, guessImportMapping, mappingComplete } from "@/lib/import/detect";
import { tableToDrafts } from "@/lib/import/draft";
import { readImportSource } from "@/lib/import/read";
import { IMPORT_LIMITS } from "@/lib/import/types";
import { chunkRows } from "@/lib/import/validate";

const ROWS = 100_000;

/**
 * Permanent 100k-row import gate. The workbench parses the whole file in the browser worker and
 * then saves it in resumable 5000-row chunks sharing one group id; these tests pin both halves of
 * that contract so a limit change or a quadratic loop cannot slip in unnoticed.
 */
describe("100k-row import pipeline", () => {
  it("parses 100k CSV rows in one pass and builds every draft within the cap", async () => {
    const lines = new Array<string>(ROWS + 1);
    lines[0] = "Date,Description,Amount";
    for (let i = 0; i < ROWS; i += 1) {
      lines[i + 1] = `01/02/2024,Shop ${i % 5000},-${(i % 900) + 1}.50`;
    }
    const bytes = Buffer.from(lines.join("\n"), "utf8");
    expect(bytes.length).toBeLessThan(IMPORT_LIMITS.maxFileBytes);

    const started = Date.now();
    const read = await readImportSource({ bytes, name: "big.csv" });
    expect(read.format).toBe("csv");
    expect(read.sheets).toHaveLength(1);
    const table = read.sheets[0].rows;
    expect(table).toHaveLength(ROWS + 1);

    const headerRow = findImportHeaderRow(table);
    expect(headerRow).toBe(0);
    const mapping = guessImportMapping(table[headerRow]);
    expect(mappingComplete(mapping)).toBe(true);

    const { drafts, skipped, pending, total } = tableToDrafts(table.slice(headerRow + 1), mapping, {
      maxRows: ROWS,
    });
    expect(total).toBe(ROWS);
    expect(drafts).toHaveLength(ROWS);
    expect(skipped).toBe(0);
    expect(pending).toBe(0);
    expect(drafts[0]).toMatchObject({
      date: "01/02/2024",
      description: "Shop 0",
      amount: "-1.50",
    });
    expect(drafts[ROWS - 1]).toMatchObject({
      description: "Shop 4999",
      amount: "-100.50",
    });
    expect(Date.now() - started).toBeLessThan(30_000);
  }, 60_000);

  it("chunks 100k rows into 20 resumable 5000-row chunks for one undo group", () => {
    const rows = Array.from({ length: ROWS }, (_, index) => index);
    const chunks = chunkRows(rows, IMPORT_LIMITS.maxRows);
    expect(IMPORT_LIMITS.maxRows).toBe(5000);
    expect(chunks).toHaveLength(20);
    expect(chunks.every((chunk) => chunk.length === 5000)).toBe(true);
    expect(chunks[0][0]).toBe(0);
    expect(chunks[19][4999]).toBe(ROWS - 1);
    // Every row survives exactly once across the chunks.
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    expect(total).toBe(ROWS);
  });

  it("caps drafts at maxRows instead of silently keeping more", () => {
    const mapping = guessImportMapping(["Date", "Description", "Amount"]);
    const rows = Array.from({ length: 6 }, (_, index) => ["01/02/2024", `Shop ${index}`, "-10"]);
    const { drafts, skipped, total } = tableToDrafts(rows, mapping, { maxRows: 5 });
    expect(drafts).toHaveLength(5);
    expect(skipped).toBe(1);
    expect(total).toBe(6);
  });

  it("keeps the last chunk short when the row count is not a multiple of the cap", () => {
    const chunks = chunkRows(
      Array.from({ length: 100_001 }, (_, index) => index),
      5000,
    );
    expect(chunks).toHaveLength(21);
    expect(chunks[20]).toHaveLength(1);
  });
});
