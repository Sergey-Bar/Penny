import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sniffFileKind: vi.fn(), classifyDocument: vi.fn() }));

vi.mock("@/lib/csv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/csv")>()),
  sniffFileKind: mocks.sniffFileKind,
}));
vi.mock("@/lib/document-kind", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/document-kind")>();
  mocks.classifyDocument.mockImplementation(actual.classifyDocument);
  return { ...actual, classifyDocument: mocks.classifyDocument };
});
import { classifyBytes } from "@/server/documents/classify";

const pdf = new TextEncoder().encode("%PDF-1.7");
const text = new TextEncoder().encode("date,amount\n2026-12-01,-10");

beforeEach(() => {
  mocks.sniffFileKind.mockReset();
  mocks.classifyDocument.mockReset();
  mocks.classifyDocument.mockImplementation((name: string, mime: string) => {
    const lower = name.toLowerCase();
    if (mime.startsWith("image/")) return "receipt";
    if (/pension|גמל|השתלמות|פנסיה/.test(lower)) return "pension_report";
    if (/policy|פוליסה|ביטוח/.test(lower)) return "insurance_policy";
    if (/106|tax|מס/.test(lower)) return "tax_form";
    if (/\.(csv|xlsx?|ofx|qif)$/.test(lower)) return "statement";
    if (mime === "application/pdf") return "statement";
    return "other";
  });
});

describe("classifyBytes PDF name branches", () => {
  it("refines a statement name to pension, tax and receipt", () => {
    mockSniff("pdf");
    expect(classifyBytes("פסיה 2026.pdf", "application/pdf", pdf)).toBe("pension_report");
    expect(classifyBytes("טופס 2024.pdf", "application/pdf", pdf)).toBe("tax_form");
    expect(classifyBytes("קבלה.pdf", "application/pdf", pdf)).toBe("receipt");
  });

  it("refines an insurance keyword when the name guess did not", () => {
    mockSniff("pdf");
    mocks.classifyDocument.mockReturnValue("statement");
    expect(classifyBytes("policy.pdf", "application/pdf", pdf)).toBe("insurance_policy");
  });

  it("turns an unknown PDF name into a statement", () => {
    mockSniff("pdf");
    expect(classifyBytes("notes.bin", "application/octet-stream", pdf)).toBe("statement");
  });
});

describe("classifyBytes fallbacks", () => {
  it("handles text, xlsx and xls bytes with and without a name guess", () => {
    mockSniff("text");
    expect(classifyBytes("notes.bin", "application/octet-stream", text)).toBe("statement");
    expect(classifyBytes("account.csv", "text/csv", text)).toBe("statement");

    mockSniff("xlsx");
    expect(classifyBytes("book.bin", "application/octet-stream", text)).toBe("statement");
    mockSniff("xls");
    expect(classifyBytes("book.bin", "application/octet-stream", text)).toBe("statement");
  });

  it("returns the name guess for an unrecognised byte kind", () => {
    mockSniff("unknown");
    expect(classifyBytes("mystery.bin", "application/octet-stream", text)).toBe("other");
  });
});

function mockSniff(kind: string) {
  mocks.sniffFileKind.mockReturnValue(kind);
}
