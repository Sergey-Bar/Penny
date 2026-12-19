import { beforeAll, describe, expect, it, vi } from "vitest";

const pdf = vi.hoisted(() => ({ text: "" }));
const ai = vi.hoisted(() => ({ completeAI: vi.fn() }));
vi.mock("@/server/ai/ask", () => ({
  completeAI: ai.completeAI,
  aiSupportsImages: () => true,
}));
vi.mock("@/server/db/queries/settings", () => ({ getGlobalSetting: () => "openai" }));
vi.mock("unpdf", () => ({
  getDocumentProxy: vi.fn(async () => ({})),
  extractText: vi.fn(async () => ({ text: pdf.text })),
}));

let extractDocument: typeof import("@/server/documents/extract").extractDocument;

beforeAll(async () => {
  delete process.env.PENNY_PIP_KILL;
  extractDocument = (await import("@/server/documents/extract")).extractDocument;
});

const fromPdf = (kind: "statement" | "receipt", text: string, consent = false) => {
  pdf.text = text;
  return extractDocument({
    kind,
    name: `${kind}.pdf`,
    mime: "application/pdf",
    bytes: new TextEncoder().encode("%PDF-1.4"),
    consent,
  });
};

describe("PDF statement lines with a running balance", () => {
  it("takes the second-to-last amount and drops the balance", async () => {
    const result = await fromPdf(
      "statement",
      "01/12/2026 משכורת 15,000.00 32,450.12\n02/12/2026 שופרסל -350.50 32,099.62",
    );
    expect(result.transactions?.map((t) => [t.description, t.amount])).toEqual([
      ["משכורת", 15000],
      ["שופרסל", 350.5],
    ]);
  });

  it("keeps single-amount lines and a reference number in the description", async () => {
    const result = await fromPdf("statement", "01/12/2026 העברה 12345 500.00\n02/12/2026 Shop -42");
    expect(result.transactions?.map((t) => [t.description, t.amount])).toEqual([
      ["העברה 12345", 500],
      ["Shop", 42],
    ]);
  });
});

describe("receipt total", () => {
  it("takes the last number on the total line, not the VAT rate", async () => {
    const result = await fromPdf("receipt", 'Cafe\n01/11/2026\nסה"כ לתשלום (כולל מע"מ 18%) 117.00');
    expect(result.receipt?.amount).toBe(117);
  });

  it("skips a subtotal line", async () => {
    const result = await fromPdf("receipt", "Cafe\n01/11/2026\nSubtotal 99.15\nTotal 117.00");
    expect(result.receipt?.amount).toBe(117);
  });
});

describe("AI statement reply size", () => {
  it("asks for room for a long statement and warns when the reply is cut off", async () => {
    ai.completeAI.mockResolvedValueOnce(
      '{"confidence":0.9,"transactions":[{"date":"2026-11-01","description":"A","amount":5,"kind":"expense"},{"date":"2026-11',
    );
    const result = await fromPdf("statement", "no parseable rows", true);
    expect(ai.completeAI.mock.calls[0][2]).toBeGreaterThanOrEqual(8000);
    expect(result.manual).toBe(true);
    expect(result.warnings).toContain("ai_failed");
  });
});
