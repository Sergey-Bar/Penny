import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  read: null as null | (() => Promise<unknown>),
}));

vi.mock("@/lib/xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/xlsx")>();
  return {
    ...actual,
    readXlsxWorkbook: () =>
      state.read ? state.read() : actual.readXlsxWorkbook(new Uint8Array([0x50, 0x4b])),
  };
});

import { readImportSource } from "@/lib/import/read";

const workbook = (rows: string[][]) => ({
  date1904: true,
  sheets: [{ name: "Sheet1", hidden: false, rows }],
});

describe("xlsx read branches", () => {
  it("returns an xlsx workbook with no warning under the row cap", async () => {
    state.read = async () =>
      workbook([
        ["Date", "Amount"],
        ["2024-01-01", "10"],
      ]);
    const result = await readImportSource({ bytes: new Uint8Array([0x50, 0x4b]), name: "x.xlsx" });
    expect(result).toMatchObject({ format: "xlsx", date1904: true, warnings: [] });
  });

  it("warns when the workbook has more rows than the warn cap", async () => {
    state.read = async () => workbook(Array.from({ length: 1001 }, (_, i) => [`r${i}`]));
    const result = await readImportSource({ bytes: new Uint8Array([0x50, 0x4b]), name: "x.xlsx" });
    expect(result.warnings.map((w) => w.code)).toContain("tooManyRows");
  });

  it("maps a zip-bomb error to its own read error", async () => {
    state.read = async () => {
      throw new Error("zipBomb");
    };
    await expect(
      readImportSource({ bytes: new Uint8Array([0x50, 0x4b]), name: "x.xlsx" }),
    ).rejects.toMatchObject({ code: "zipBomb" });
  });

  it("maps any other workbook failure to an invalid-xml read error", async () => {
    state.read = async () => {
      throw new Error("broken archive");
    };
    await expect(
      readImportSource({ bytes: new Uint8Array([0x50, 0x4b]), name: "x.xlsx" }),
    ).rejects.toMatchObject({ code: "xmlInvalid" });

    state.read = async () => {
      throw "not an error";
    };
    await expect(
      readImportSource({ bytes: new Uint8Array([0x50, 0x4b]), name: "x.xlsx" }),
    ).rejects.toMatchObject({ code: "xmlInvalid" });
  });
});
