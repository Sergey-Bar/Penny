import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  statement: "throw" as "throw" | "empty" | "skipped",
  decodeThrows: false,
}));

vi.mock("@/lib/file-import", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/file-import")>();
  return {
    ...actual,
    statementRows: async () => {
      if (state.statement === "throw") throw new Error("noHeader");
      if (state.statement === "empty")
        return { rows: [], skipped: 0, source: "bank", signAssumed: false };
      return {
        rows: [{ date: "2026-11-01", description: "Shop", amount: -10 }],
        skipped: 2,
        source: "card",
        signAssumed: true,
      };
    },
  };
});

vi.mock("@/lib/csv", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/csv")>();
  return {
    ...actual,
    decodeStatementText: (bytes: ArrayBuffer | Uint8Array) => {
      if (state.decodeThrows) throw new Error("bad encoding");
      return actual.decodeStatementText(bytes);
    },
  };
});

vi.mock("@/server/ai/ask", () => ({
  completeAI: vi.fn(async () => null),
  aiSupportsImages: () => true,
}));
vi.mock("@/server/db/queries/settings", () => ({ getGlobalSetting: () => "openai" }));

let extractDocument: typeof import("@/server/documents/extract").extractDocument;

beforeAll(async () => {
  delete process.env.PENNY_PIP_KILL;
  extractDocument = (await import("@/server/documents/extract")).extractDocument;
});

beforeEach(() => {
  state.statement = "throw";
  state.decodeThrows = false;
});

const bytes = (text: string) => new TextEncoder().encode(text);

describe("document extraction local fallbacks", () => {
  it("falls through to the text parser when the CSV reader throws", async () => {
    const result = await extractDocument({
      kind: "statement",
      name: "statement.csv",
      mime: "text/csv",
      bytes: bytes("2026-11-01 Shop 10"),
      consent: false,
    });
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions?.[0]).toMatchObject({ description: "Shop", amount: 10 });
  });

  it("keeps an empty CSV statement at zero confidence", async () => {
    state.statement = "empty";
    const result = await extractDocument({
      kind: "statement",
      name: "statement.csv",
      mime: "text/csv",
      bytes: bytes("nothing dated here"),
      consent: false,
    });
    expect(result.confidence).toBe(0);
    expect(result.fields).toEqual({ rows: 0, skipped: 0 });
    expect(result.transactions).toEqual([]);
  });

  it("warns about skipped rows and an assumed expense sign", async () => {
    state.statement = "skipped";
    const result = await extractDocument({
      kind: "statement",
      name: "statement.csv",
      mime: "text/csv",
      bytes: bytes("nothing dated here"),
      consent: false,
    });
    expect(result.confidence).toBe(0.92);
    expect(result.fields).toEqual({ rows: 1, skipped: 2 });
    expect(result.warnings).toEqual(["skipped_rows", "sign_assumed_expense"]);
    expect(result.transactions?.[0]).toMatchObject({ kind: "expense", confidence: 0.92 });
  });

  it("decodes text with TextDecoder when the statement decoder throws", async () => {
    state.decodeThrows = true;
    const result = await extractDocument({
      kind: "other",
      name: "notes.txt",
      mime: "text/plain",
      bytes: bytes("plain notes"),
      consent: false,
    });
    expect(result.needsConsent).toBe(false);
    expect(result.manual).toBe(true);
    expect(result.warnings).toEqual(["needs_ai_consent"]);
  });
});
