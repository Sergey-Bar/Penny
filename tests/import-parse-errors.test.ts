import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  error: null as unknown,
}));

vi.mock("@/lib/import/read", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/import/read")>();
  return {
    ...actual,
    readImportSource: async (input: { bytes: Uint8Array; name: string }) => {
      if (state.error) throw state.error;
      return actual.readImportSource(input);
    },
  };
});

import { parseImportBytes } from "@/server/lib/import/parse";
import { ImportReadError } from "@/lib/import/read";

const bytes = new TextEncoder().encode("anything");

describe("parseImportBytes read errors", () => {
  it("maps read error codes to HTTP statuses", async () => {
    const cases: [ConstructorParameters<typeof ImportReadError>[0], number][] = [
      ["tooLarge", 413],
      ["noRows", 400],
      ["unsupportedFormat", 415],
    ];
    for (const [code, status] of cases) {
      state.error = new ImportReadError(code);
      const error = await parseImportBytes(1, { bytes, name: "x.csv" }).catch(
        (caught: unknown) => caught as unknown as { status: number; code: string },
      );
      expect((error as { status: number }).status).toBe(status);
      expect((error as { code: string }).code).toBe(code);
    }
  });

  it("passes an unrelated error through unchanged", async () => {
    const original = new Error("disk is on fire");
    state.error = original;
    const error = await parseImportBytes(1, { bytes, name: "x.csv" }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBe(original);
  });
});
