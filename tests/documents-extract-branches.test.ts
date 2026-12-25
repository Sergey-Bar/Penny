import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({
  completeAI: vi.fn(),
  canSee: true,
  provider: "openai" as string | null,
}));
const pdf = vi.hoisted(() => ({ text: "", reject: false }));

vi.mock("@/server/ai/ask", () => ({
  completeAI: ai.completeAI,
  aiSupportsImages: () => ai.canSee,
}));
vi.mock("@/server/db/queries/settings", () => ({
  getGlobalSetting: () => ai.provider,
}));
vi.mock("unpdf", () => ({
  getDocumentProxy: vi.fn(async () => {
    if (pdf.reject) throw new Error("damaged pdf");
    return {};
  }),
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
  pdf.text = "";
  pdf.reject = false;
  delete process.env.PENNY_PIP_KILL;
});

const bytes = (text: string) => new TextEncoder().encode(text);

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function reply(value: unknown): string {
  return JSON.stringify(value);
}

describe("document extraction model parsing branches", () => {
  it("validates transaction rows, confidence and evidence from the model", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({
        confidence: "0.66",
        transactions: [
          { date: "2026-11-01", description: " Income ", amount: "1,234.567", kind: "income" },
          { date: "2026-11-02", description: "Default negative", amount: -5 },
          { date: "2026-11-03", description: "Default positive", amount: 5 },
          {
            date: "2026-11-06",
            description: "Explicit expense",
            amount: 5,
            kind: "expense",
            confidence: 0.1,
          },
          null,
          7,
          { date: "2026-02-30", description: "Bad date", amount: 5 },
          { date: "2026-11-04", description: "", amount: 5 },
          { date: "2026-11-05", description: "Zero", amount: 0 },
        ],
        evidence: [
          { label: "L", quote: "Q", page: 2 },
          { label: "L2" },
          { label: "" },
          null,
          7,
          { page: 1 },
        ],
      }),
    );
    const result = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes("plain text with no dated rows"),
      consent: true,
    });
    expect(result.usedAI).toBe(true);
    expect(result.confidence).toBe(0.66);
    expect(result.transactions).toHaveLength(4);
    expect(result.transactions?.[0]).toMatchObject({ amount: 1234.57, kind: "income" });
    expect(result.transactions?.[1]).toMatchObject({ kind: "expense", confidence: 0.66 });
    expect(result.transactions?.[2]).toMatchObject({ kind: "income" });
    expect(result.transactions?.[3]).toMatchObject({ kind: "expense", confidence: 0.1 });
    expect(result.evidence).toEqual([
      { label: "L", quote: "Q", page: 2 },
      { label: "L2", quote: undefined, page: undefined },
    ]);
  });

  it("rejects a non-array transaction list and evidence", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({ confidence: 0.5, transactions: "nope", evidence: "nope" }),
    );
    const result = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes("plain text"),
      consent: true,
    });
    expect(result.manual).toBe(true);
    expect(result.warnings).toContain("could_not_extract");
  });

  it("parses policy fallbacks and ignores a policy without a name", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({
        confidence: 0.4,
        policy: {
          name: "Home",
          kind: "weird",
          premium: -10,
          renewalMonth: "2026-13",
          startDate: "2026-02-30",
          endDate: "2026-03-01",
          coverage: "100",
          deductible: null,
          provider: "Clalit",
          insured: "Family",
          agentName: "Agent",
          agentPhone: "050",
          notes: "note",
        },
      }),
    );
    const policy = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy text"),
      consent: true,
    });
    expect(policy.insurancePolicy).toMatchObject({
      name: "Home",
      kind: "other",
      monthlyPremium: 0,
      renewalMonth: null,
      startDate: null,
      endDate: "2026-03-01",
      coverage: 100,
      deductible: null,
    });

    ai.completeAI.mockResolvedValueOnce(reply({ confidence: 0.4, policy: { monthlyPremium: 10 } }));
    const missing = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy text"),
      consent: true,
    });
    expect(missing.insurancePolicy).toBeUndefined();
    expect(missing.warnings).toContain("could_not_extract");
  });

  it("parses a receipt with a default currency and rejects a non-object receipt", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({
        confidence: 0.7,
        receipt: { merchant: "Cafe", date: "2026-11-01", amount: "1,234" },
      }),
    );
    const receipt = await extractDocument({
      kind: "receipt",
      name: "receipt.txt",
      mime: "text/plain",
      bytes: bytes("receipt text without a total"),
      consent: true,
    });
    expect(receipt.receipt).toMatchObject({ merchant: "Cafe", amount: 1234, currency: "ILS" });

    ai.completeAI.mockResolvedValueOnce(reply({ confidence: 0.7, receipt: null }));
    const missing = await extractDocument({
      kind: "receipt",
      name: "receipt.txt",
      mime: "text/plain",
      bytes: bytes("receipt text without a total"),
      consent: true,
    });
    expect(missing.receipt).toBeUndefined();
    expect(missing.warnings).toContain("could_not_extract");
  });

  it("parses tax forms, rejects an impossible year and warns about a missing tax pack", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({ confidence: 0.8, tax: { year: "1999", form: "106" } }),
    );
    const old = await extractDocument({
      kind: "tax_form",
      name: "106.txt",
      mime: "text/plain",
      bytes: bytes("form text"),
      consent: true,
    });
    expect(old.taxForm).toBeUndefined();
    expect(old.warnings).toContain("could_not_extract");

    ai.completeAI.mockResolvedValueOnce(
      reply({ confidence: 0.8, tax: { year: 2025, form: "other" } }),
    );
    const noPack = await extractDocument({
      kind: "tax_form",
      name: "106.txt",
      mime: "text/plain",
      bytes: bytes("form text"),
      consent: true,
    });
    expect(noPack.taxForm).toMatchObject({ year: 2025, form: "other", employer: null });
    expect(noPack.fields).toMatchObject({
      year: 2025,
      form: "other",
      employer: null,
      grossIncome: null,
      taxWithheld: null,
    });
    expect(noPack.warnings).toContain("tax_pack_stale");

    ai.completeAI.mockResolvedValueOnce(
      reply({ confidence: 0.8, tax: { year: 2027, form: "106" } }),
    );
    const stale2027 = await extractDocument({
      kind: "tax_form",
      name: "106.txt",
      mime: "text/plain",
      bytes: bytes("form text"),
      consent: true,
    });
    expect(stale2027.warnings).toContain("tax_pack_stale");
    expect(stale2027.warnings).not.toContain("tax_pack_found");

    ai.completeAI.mockResolvedValueOnce(reply({ confidence: 0.8, tax: null }));
    const missing = await extractDocument({
      kind: "tax_form",
      name: "106.txt",
      mime: "text/plain",
      bytes: bytes("form text"),
      consent: true,
    });
    expect(missing.taxForm).toBeUndefined();
  });

  it("normalizes a pension report sent by the model without a report wrapper", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({
        confidence: 0.9,
        asOf: "2026-06-30",
        products: [{ name: "Fund", provider: "Prov", balance: 500 }],
      }),
    );
    const result = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes("pension text"),
      consent: true,
    });
    expect(result.pension).toMatchObject({
      asOf: "2026-06-30",
      source: "document",
      totalSavings: 500,
    });
    expect(result.pension?.products[0]).toMatchObject({ type: "pension", name: "Fund" });

    ai.completeAI.mockResolvedValueOnce(reply({ confidence: 0.9, report: [] }));
    const arrayReport = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes("pension text"),
      consent: true,
    });
    expect(arrayReport.warnings).toContain("could_not_extract");

    ai.completeAI.mockResolvedValueOnce(
      reply({
        confidence: 0.9,
        report: { asOf: "bad", summary: { totalSavings: 10 }, products: "none" },
      }),
    );
    const invalid = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes("pension text"),
      consent: true,
    });
    expect(invalid.warnings).toContain("could_not_extract");
  });

  it("keeps a model failure and malformed JSON as a manual result", async () => {
    ai.completeAI.mockRejectedValueOnce(new Error("provider down"));
    const rejected = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy"),
      consent: true,
    });
    expect(rejected.manual).toBe(true);
    expect(rejected.warnings).toContain("ai_failed");

    ai.completeAI.mockResolvedValueOnce("prefix {broken json} suffix");
    const malformed = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy"),
      consent: true,
    });
    expect(malformed.manual).toBe(true);
    expect(malformed.warnings).toContain("ai_failed");
  });

  it("reads images with or without a readable receipt and warns when a non-receipt kind is sent", async () => {
    ai.completeAI.mockResolvedValueOnce(
      reply({ receipt: { merchant: "Shop", date: "2026-11-01", amount: 25 } }),
    );
    const image = await extractDocument({
      kind: "statement",
      name: "image.png",
      mime: "image/png",
      bytes: png,
      consent: true,
    });
    expect(image.kind).toBe("receipt");
    expect(image.confidence).toBe(0.72);
    expect(image.receipt?.merchant).toBe("Shop");
    expect(image.warnings).toContain("image_read_as_receipt");

    ai.completeAI.mockResolvedValueOnce(reply({ confidence: 0.9 }));
    const empty = await extractDocument({
      kind: "receipt",
      name: "image.png",
      mime: "image/png",
      bytes: png,
      consent: true,
    });
    expect(empty.usedAI).toBe(true);
    expect(empty.confidence).toBe(0.9);
    expect(empty.warnings).toContain("could_not_read_receipt");

    ai.completeAI.mockResolvedValueOnce("not a json object");
    const unreadable = await extractDocument({
      kind: "receipt",
      name: "image.png",
      mime: "image/png",
      bytes: png,
      consent: true,
    });
    expect(unreadable.confidence).toBe(0);
    expect(unreadable.warnings).toContain("could_not_read_receipt");
  });

  it("treats an empty PDF text layer and a damaged PDF as a scan", async () => {
    pdf.text = "   ";
    const empty = await extractDocument({
      kind: "statement",
      name: "scan.pdf",
      mime: "application/pdf",
      bytes: bytes("%PDF-1.4"),
      consent: true,
    });
    expect(empty.manual).toBe(true);
    expect(empty.warnings).toContain("scanned_pdf_no_text_layer");

    pdf.reject = true;
    const damaged = await extractDocument({
      kind: "statement",
      name: "scan.pdf",
      mime: "application/pdf",
      bytes: bytes("%PDF-1.4"),
      consent: true,
    });
    expect(damaged.manual).toBe(true);
    expect(damaged.warnings).toContain("scanned_pdf_no_text_layer");
  });

  it("falls back from a malformed pension JSON and reads a pension CSV", async () => {
    const invalidJson = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes('{"asOf":"2026-06-30"'),
      consent: false,
    });
    expect(invalidJson.needsConsent).toBe(true);

    const invalidReport = await extractDocument({
      kind: "pension_report",
      name: "pension.txt",
      mime: "text/plain",
      bytes: bytes('{"asOf":"2026-06-30"}'),
      consent: false,
    });
    expect(invalidReport.needsConsent).toBe(true);

    const csv =
      "asOf,totalSavings,type,name,provider,balance\n2026-06-30,1000,pension,Fund,Prov,1000\n";
    const parsed = await extractDocument({
      kind: "pension_report",
      name: "pension.csv",
      mime: "text/csv",
      bytes: bytes(csv),
      consent: false,
    });
    expect(parsed.pension).toMatchObject({ totalSavings: 1000 });
    expect(parsed.confidence).toBe(0.9);
  });

  it("parses dated text statements, signed rows and two-digit years", async () => {
    const negatives = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes("2026-11-01 Shop -100\n2026-11-02 Cafe -42"),
      consent: false,
    });
    expect(negatives.transactions?.map((row) => row.kind)).toEqual(["expense", "expense"]);
    expect(negatives.warnings).not.toContain("sign_assumed_expense");

    const shortYear = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes("01/11/26 Shop 42"),
      consent: false,
    });
    expect(shortYear.transactions?.[0]).toMatchObject({ date: "2026-11-01", amount: 42 });
    expect(shortYear.warnings).toContain("sign_assumed_expense");

    const skipped = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes("2026-02-30 Bad 10\n2026-11-01 Zero 0\n2026-11-02 Valid 10"),
      consent: false,
    });
    expect(skipped.transactions).toHaveLength(1);
    expect(skipped.transactions?.[0]?.description).toBe("Valid");

    const many = Array.from({ length: 501 }, () => "2026-11-01 Shop 1").join("\n");
    const capped = await extractDocument({
      kind: "statement",
      name: "statement.txt",
      mime: "text/plain",
      bytes: bytes(many),
      consent: false,
    });
    expect(capped.transactions).toHaveLength(500);
  });

  it("reads receipt text and leaves a receipt without a date for consent", async () => {
    const receipt = await extractDocument({
      kind: "receipt",
      name: "receipt.txt",
      mime: "text/plain",
      bytes: bytes("Cafe\n01/11/26\nTotal 42"),
      consent: false,
    });
    expect(receipt.receipt).toMatchObject({ merchant: "Cafe", date: "2026-11-01", amount: 42 });

    const noDate = await extractDocument({
      kind: "receipt",
      name: "receipt.txt",
      mime: "text/plain",
      bytes: bytes("Cafe\nTotal 42"),
      consent: false,
    });
    expect(noDate.receipt).toBeUndefined();
    expect(noDate.needsConsent).toBe(true);
  });

  it("turns AI off when the provider setting is unset", async () => {
    ai.provider = null;
    const result = await extractDocument({
      kind: "insurance_policy",
      name: "policy.txt",
      mime: "text/plain",
      bytes: bytes("policy"),
      consent: true,
    });
    expect(result.manual).toBe(true);
    expect(result.warnings).toContain("ai_off");
  });
});
