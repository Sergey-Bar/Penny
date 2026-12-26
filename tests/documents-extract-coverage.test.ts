import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({
  completeAI: vi.fn(),
  canSee: true,
  provider: "openai" as string | null,
}));
const ocr = vi.hoisted(() => ({ available: false, run: vi.fn() }));
const pdf = vi.hoisted(() => ({ text: "" }));

vi.mock("@/server/ai/ask", () => ({
  completeAI: ai.completeAI,
  aiSupportsImages: () => ai.canSee,
}));
vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: () => ai.provider,
}));
vi.mock("@/server/documents/local-ocr", () => ({
  localOcrAvailable: () => ocr.available,
  runLocalOcr: () => ocr.run(),
}));
vi.mock("unpdf", () => ({
  getDocumentProxy: vi.fn(async () => ({})),
  extractText: vi.fn(async () => ({ text: pdf.text })),
}));

let extractDocument: typeof import("@/server/documents/extract").extractDocument;

beforeAll(async () => {
  delete process.env.PENNY_PIP_KILL;
  extractDocument = (await import("@/server/documents/extract")).extractDocument;
});

beforeEach(() => {
  ai.completeAI.mockReset();
  ai.canSee = true;
  ai.provider = "openai";
  ocr.available = false;
  ocr.run.mockReset();
  pdf.text = "";
  delete process.env.PENNY_PIP_KILL;
});

const bytes = (text: string) => new TextEncoder().encode(text);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const xlsx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);

describe("document extraction coverage", () => {
  it("reads a receipt with local OCR, two-digit and four-digit dates, and skips subtotals", async () => {
    ocr.available = true;
    ocr.run.mockResolvedValueOnce("Cafe\n01/11/2026\nSubtotal 30.00\nTotal 42.50");
    const fourDigit = await extractDocument({
      kind: "receipt",
      name: "receipt.png",
      mime: "image/png",
      bytes: png,
      consent: false,
    });
    expect(fourDigit.receipt).toMatchObject({
      merchant: "Cafe",
      date: "2026-11-01",
      amount: 42.5,
    });
    expect(fourDigit.evidence).toEqual([{ label: "total", quote: "Total 42.50" }]);

    ocr.run.mockResolvedValueOnce("Shop\n01/11/26\nTotal 18.00");
    const twoDigit = await extractDocument({
      kind: "receipt",
      name: "receipt.png",
      mime: "image/png",
      bytes: png,
      consent: false,
    });
    expect(twoDigit.receipt).toMatchObject({ date: "2026-11-01", amount: 18 });
  });

  it("marks unreadable, numberless and failing local OCR results as manual", async () => {
    ocr.available = true;
    ocr.run.mockResolvedValueOnce("Cafe\nTotal 42.50");
    const noDate = await extractDocument({
      kind: "receipt",
      name: "receipt.png",
      mime: "image/png",
      bytes: png,
      consent: false,
    });
    expect(noDate.manual).toBe(true);
    expect(noDate.warnings).toContain("local_ocr_unreadable");

    ocr.run.mockResolvedValueOnce("Cafe\n01/11/2026\nTotal");
    const noAmount = await extractDocument({
      kind: "receipt",
      name: "receipt.png",
      mime: "image/png",
      bytes: png,
      consent: false,
    });
    expect(noAmount.manual).toBe(true);
    expect(noAmount.warnings).toContain("local_ocr_unreadable");

    ocr.run.mockRejectedValueOnce(new Error("ocr crashed"));
    const failed = await extractDocument({
      kind: "receipt",
      name: "receipt.png",
      mime: "image/png",
      bytes: png,
      consent: false,
    });
    expect(failed.manual).toBe(true);
    expect(failed.warnings).toContain("local_ocr_unavailable");
  });

  it("rejects non-object JSON replies from the model", async () => {
    ai.completeAI.mockResolvedValueOnce("[]");
    const arrayReply = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy text"),
      consent: true,
    });
    expect(arrayReply.manual).toBe(true);
    expect(arrayReply.warnings).toContain("ai_failed");

    ai.completeAI.mockResolvedValueOnce("null");
    const nullReply = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy text"),
      consent: true,
    });
    expect(nullReply.warnings).toContain("ai_failed");
  });

  it("handles invalid numeric fields, refunds and a valid renewal month", async () => {
    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: "not-a-number",
        transactions: [
          {
            date: "2026-11-01",
            description: "Refunded item",
            amount: 50,
            kind: "income",
            refund: true,
            confidence: "bad-value",
          },
          {
            date: "2026-11-02",
            description: "Refund kind",
            amount: 20,
            kind: "refund",
          },
        ],
      }),
    );
    const statement = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes("plain statement text"),
      consent: true,
    });
    expect(statement.confidence).toBe(0.7);
    expect(statement.transactions).toHaveLength(2);
    expect(statement.transactions?.[0]).toMatchObject({
      kind: "expense",
      refund: true,
      confidence: 0.7,
    });
    expect(statement.transactions?.[1]).toMatchObject({ kind: "expense", refund: true });

    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: 0.8,
        policy: { name: "Life", kind: "life", monthlyPremium: 50, renewalMonth: "2026-01" },
      }),
    );
    const policy = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy text"),
      consent: true,
    });
    expect(policy.insurancePolicy?.renewalMonth).toBe("2026-01");
  });

  it("rejects model receipts with a zero amount or missing date", async () => {
    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: 0.6,
        receipt: { merchant: "Cafe", date: "2026-11-01", amount: 0 },
      }),
    );
    const zero = await extractDocument({
      kind: "receipt",
      name: "receipt.txt",
      mime: "text/plain",
      bytes: bytes("receipt text without total"),
      consent: true,
    });
    expect(zero.receipt).toBeUndefined();
    expect(zero.warnings).toContain("could_not_extract");

    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: 0.6,
        receipt: { merchant: "Cafe", date: "bad-date", amount: 25 },
      }),
    );
    const noDate = await extractDocument({
      kind: "receipt",
      name: "receipt.txt",
      mime: "text/plain",
      bytes: bytes("receipt text without total"),
      consent: true,
    });
    expect(noDate.receipt).toBeUndefined();
  });

  it("normalizes AI pension products with missing fields and invalid balances", async () => {
    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: 0.9,
        report: {
          asOf: "2026-06-30",
          summary: {},
          products: [
            { provider: "Provider", balance: 100 },
            { provider: "Provider Two" },
          ],
        },
      }),
    );
    const normalized = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes("pension text"),
      consent: true,
    });
    expect(normalized.pension).toMatchObject({
      totalSavings: 100,
      source: "document",
      file: "pension.txt",
    });
    expect(normalized.pension?.products).toHaveLength(2);
    expect(normalized.pension?.products[0]).toMatchObject({
      type: "pension",
      name: "Pension product",
      provider: "Provider",
      policyNumber: "",
      balance: 100,
    });
    expect(normalized.pension?.products[1]).toMatchObject({ balance: 0 });

    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: 0.9,
        report: { asOf: "2026-06-30", summary: {}, products: [null] },
      }),
    );
    const nullProduct = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes("pension text"),
      consent: true,
    });
    expect(nullProduct.warnings).toContain("could_not_extract");

    ai.completeAI.mockResolvedValueOnce(
      JSON.stringify({
        confidence: 0.9,
        report: {
          asOf: "2026-06-30",
          summary: {},
          products: [
            {
              type: "pension",
              name: "Bad Balance",
              provider: "Provider",
              balance: "not-a-number",
            },
          ],
        },
      }),
    );
    const invalidBalance = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes("pension text"),
      consent: true,
    });
    expect(invalidBalance.warnings).toContain("could_not_extract");
  });

  it("accepts a .json pension name for binary files and rejects a binary non-json file", async () => {
    const jsonNamed = await extractDocument({
      kind: "pension_report",
      name: "pension.json",
      mime: "application/octet-stream",
      bytes: xlsx,
      consent: false,
    });
    expect(jsonNamed.needsConsent).toBe(true);

    const binary = await extractDocument({
      kind: "pension_report",
      name: "pension.xlsx",
      mime: "application/octet-stream",
      bytes: xlsx,
      consent: false,
    });
    expect(binary.needsConsent).toBe(true);

    ai.provider = "none";
    const binaryNoConsent = await extractDocument({
      kind: "other",
      name: "notes.xlsx",
      mime: "application/octet-stream",
      bytes: xlsx,
      consent: true,
    });
    expect(binaryNoConsent.manual).toBe(true);
  });
});
