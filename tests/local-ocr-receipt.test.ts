import { beforeEach, describe, expect, it, vi } from "vitest";

const ocr = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("@/server/documents/local-ocr", () => ({
  localOcrAvailable: () => true,
  runLocalOcr: ocr.run,
}));

const { extractDocument } = await import("@/server/documents/extract");

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const read = (text: string) => {
  ocr.run.mockResolvedValue(text);
  return extractDocument({
    kind: "receipt",
    name: "receipt.png",
    mime: "image/png",
    bytes: png,
    consent: false,
  });
};

describe("receipt read by local OCR", () => {
  beforeEach(() => {
    ocr.run.mockReset();
  });

  it("takes the total, not the subtotal or the VAT rate, and sends nothing to a model", async () => {
    const result = await read("Corner Shop\nSubtotal 90.00\nTotal 17% 1,105.30\n03/11/26");
    expect(result.receipt).toMatchObject({
      merchant: "Corner Shop",
      amount: 1105.3,
      date: "2026-11-03",
    });
    expect(result.usedAI).toBe(false);
    expect(result.needsConsent).toBeFalsy();
  });

  it("asks for manual entry when a field is missing or impossible, or the program fails", async () => {
    for (const text of ["", "Shop\nTotal 50", "Shop\nTotal 50\n45/13/2026", "Shop\n01.02.2026"]) {
      const result = await read(text);
      expect(result.manual, text).toBe(true);
      expect(result.warnings).toContain("local_ocr_unreadable");
    }
    ocr.run.mockRejectedValue(new Error("down"));
    const failed = await extractDocument({
      kind: "receipt",
      name: "receipt.png",
      mime: "image/png",
      bytes: png,
      consent: true,
    });
    expect(failed.warnings).toContain("local_ocr_unavailable");
    expect(failed.usedAI).toBe(false);
  });
});
