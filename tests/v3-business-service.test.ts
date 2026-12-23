import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  getBusinessProfile: vi.fn(),
  getBusinessReport: vi.fn(),
  listBusinessDocuments: vi.fn(),
  listVatDeductibleCategories: vi.fn(),
}));

vi.mock("@penny/db", () => db);

import {
  accountantPackage,
  businessDeadlines,
  businessTasks,
  estimateVat,
} from "@/server/v3/business";

const profile = {
  mode: "osek_murshe" as const,
  vatRegistered: true,
  vatFrequency: "monthly" as const,
  pricesIncludeVat: false,
  taxReservePct: 30,
  fiscalYear: 2026,
};

const report = {
  from: "2026-12-01",
  to: "2026-12-31",
  expenses: 1000,
  income: 2000,
  net: 1000,
  businessTransactions: 2,
  months: [],
  categories: [],
  merchants: [],
  rows: [
    { category: "Office", business: -1000, kind: "expense" as const },
    { category: "Sales", business: 2000, kind: "income" as const },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  db.getBusinessProfile.mockResolvedValue(profile);
  db.getBusinessReport.mockResolvedValue(report);
  db.listBusinessDocuments.mockResolvedValue([
    {
      id: 1,
      name: "invoice.pdf",
      kind: "invoice",
      status: "filed",
      createdAt: "2026-12-02 10:00:00",
    },
  ]);
  db.listVatDeductibleCategories.mockResolvedValue(["office"]);
});

describe("v3 business service", () => {
  it("estimates VAT for the current period and deducts allowlisted input", async () => {
    const estimate = await estimateVat({} as never, "1", { today: "2026-12-15" });
    expect(estimate.from).toBe("2026-12-01");
    expect(estimate.to).toBe("2026-12-31");
    expect(estimate.rate).toBeGreaterThan(0);
    expect(estimate.output.net).toBe(2000);
    expect(estimate.input.net).toBe(1000);
    expect(db.listVatDeductibleCategories).toHaveBeenCalledWith({}, "1");
  });

  it("returns deadlines and tasks from the profile and tax pack", async () => {
    const deadlines = await businessDeadlines({} as never, "1", "2026-12-01", 120);
    expect(Array.isArray(deadlines)).toBe(true);
    const tasks = await businessTasks({} as never, "1", "2026-12-01");
    expect(Array.isArray(tasks)).toBe(true);
    expect(tasks.some((task) => task.key)).toBe(true);
  });

  it("builds one accountant package with report, VAT, reserve and documents", async () => {
    const pkg = await accountantPackage({} as never, "1", "2026-12-01", "2026-12-31");
    expect(pkg.from).toBe("2026-12-01");
    expect(pkg.to).toBe("2026-12-31");
    expect(pkg.profile).toEqual(profile);
    expect(pkg.report).toEqual(report);
    expect(pkg.reserve).toBe(300);
    expect(pkg.documents).toHaveLength(1);
    expect(pkg.note).toMatch(/accountant/i);
    expect(pkg.vat.rate).toBeGreaterThan(0);
  });
});
