import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { findRepeated } from "@/lib/import/dedupe";

let parseImportFile: typeof import("@/server/lib/import/parse").parseImportFile;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-parse-file-"));
  await import("@/server/db/index");
  ({ parseImportFile } = await import("@/server/lib/import/parse"));
});

afterEach(() => vi.restoreAllMocks());

describe("parseImportFile reads", () => {
  it("reads the whole file before parsing when a single read is short", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-parse-file-src-"));
    const filePath = path.join(dir, "statement.csv");
    const csv = "תאריך,תיאור,סכום\n01/02/2024,שופרסל,-84.90\n02/02/2024,משכורת,9000\n";
    fs.writeFileSync(filePath, csv, "utf8");

    const realOpen = fsp.open;
    vi.spyOn(fsp, "open").mockImplementation(async (...args) => {
      const handle = await realOpen(...args);
      if (String(args[0]) === filePath) {
        const realRead = handle.read.bind(handle);
        handle.read = ((buffer: Buffer, offset: number, length: number, position: number) =>
          realRead(buffer, offset, Math.min(length, 5), position)) as typeof handle.read;
      }
      return handle;
    });

    const result = await parseImportFile(1, {
      path: filePath,
      fileName: "statement.csv",
      size: fs.statSync(filePath).size,
    });
    expect(result.rows.total).toBe(2);
    expect(result.rows.page.map((row) => row.description)).toEqual(["שופרסל", "משכורת"]);
  });

  it("parses the synthetic Israeli CSV fixture and detects the repeated refund", async () => {
    // Synthetic only: invented merchant names, amounts and reference numbers.
    const fixturePath = path.resolve(process.cwd(), "tests/fixtures/synthetic-israeli-bank.csv");
    const result = await parseImportFile(1, {
      path: fixturePath,
      fileName: "synthetic-israeli-bank.csv",
      size: fs.statSync(fixturePath).size,
    });

    expect(
      result.rows.page.map((row) => ({
        date: row.date,
        description: row.description,
        amount: Number(row.amount),
        kind: row.kind,
      })),
    ).toEqual([
      { date: "01/03/2026", description: "סופרמרקט סינתטי", amount: -150.5, kind: "expense" },
      { date: "13/03/2026", description: "משכורת סינתטית", amount: 12000, kind: "income" },
      { date: "25/03/2026", description: "החזר סינתטי", amount: 45, kind: "refund" },
      { date: "25/03/2026", description: "החזר סינתטי", amount: 45, kind: "refund" },
    ]);
    expect(result.dateOrder).toBe("dmy");
    const repeated = findRepeated(
      result.rows.page.map((row) => ({
        accountId: 1,
        date: row.date,
        description: row.description,
        signedAmount: Number(row.amount),
      })),
    );
    expect(repeated).toEqual([false, false, false, true]);
  });

  it("parses the synthetic OFX fixture including comma decimals, duplicates, and skips malformed rows", async () => {
    const fixturePath = path.resolve(process.cwd(), "tests/fixtures/synthetic-statement.ofx");
    const result = await parseImportFile(1, {
      path: fixturePath,
      fileName: "synthetic-statement.ofx",
      size: fs.statSync(fixturePath).size,
    });

    // Draft amounts are the raw cell strings from readImportSource (String(txn.amount)).
    expect(result.rows.total).toBe(4);
    expect(
      result.rows.page.map((row) => ({
        date: row.date,
        description: row.description,
        amount: Number(row.amount),
        identifier: row.identifier,
      })),
    ).toEqual([
      {
        date: "2026-03-01",
        description: "Synthetic Corner Bakery · Morning pastry",
        amount: -12.5,
        identifier: "SYNTH-001",
      },
      {
        date: "2026-03-05",
        description: "Synthetic Payroll",
        amount: 100,
        identifier: "SYNTH-002",
      },
      {
        date: "2026-03-10",
        description: "Synthetic Bookshop",
        amount: -45,
        identifier: "SYNTH-003",
      },
      {
        date: "2026-03-10",
        description: "Synthetic Bookshop",
        amount: -45,
        identifier: "SYNTH-003",
      },
    ]);
    expect(result.rows.page.map((row) => row.identifier)).not.toContain("SYNTH-BAD");
  });
});
