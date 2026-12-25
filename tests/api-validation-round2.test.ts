import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/lib/workspace-context", () => ({
  getWorkspaceIdFromRequest: vi.fn(() => 1),
}));
vi.mock("@/server/db/queries/price-alerts", () => ({
  listPriceAlerts: vi.fn(() => []),
  createPriceAlert: vi.fn(),
  deletePriceAlert: vi.fn(),
}));

import { DELETE as alertsDelete, POST as alertsPost } from "@/app/api/alerts/route";
import { PATCH as budgetsPatch } from "@/app/api/budgets/period/route";
import { POST as creditPost } from "@/app/api/credit-scores/route";
import { POST as savingsPost } from "@/app/api/savings-done/route";
import { createPriceAlert } from "@/server/db/queries/price-alerts";

const req = (body: unknown) =>
  new Request("http://test.local/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("API strict numeric and date validation", () => {
  it("rejects boolean price and invalid alert id bodies", async () => {
    expect((await alertsPost(req({ symbol: "VTI", direction: "above", price: true }))).status).toBe(
      400,
    );
    expect((await alertsPost(req({ symbol: "VTI", direction: "above", price: " " }))).status).toBe(
      400,
    );
    expect(
      (await alertsPost(req({ symbol: "VTI", direction: "above", price: "0x10" }))).status,
    ).toBe(400);
    expect(createPriceAlert).not.toHaveBeenCalled();
  });

  it("rejects impossible credit-score dates and boolean scores", async () => {
    expect((await creditPost(req({ date: "2026-02-30", score: 700 }))).status).toBe(400);
    expect((await creditPost(req({ date: "2026-02-28", score: true }))).status).toBe(400);
    expect((await creditPost(req({ date: "2026-02-28", score: " " }))).status).toBe(400);
  });

  it("rejects boolean budget ids/amounts and impossible goal dates", async () => {
    expect((await budgetsPatch(req({ categoryId: true, rollover: "positive" }))).status).toBe(400);
    expect(
      (await budgetsPatch(req({ categoryId: 2, goalAmount: true, goalDue: "2026-02-28" }))).status,
    ).toBe(400);
    expect(
      (await budgetsPatch(req({ categoryId: 2, goalAmount: "0x10", goalDue: "2026-02-28" })))
        .status,
    ).toBe(400);
    expect((await budgetsPatch(req({ categoryId: "0x10", rollover: "positive" }))).status).toBe(
      400,
    );
    expect((await alertsPost(req({ symbol: "VTI", direction: "above", price: " " }))).status).toBe(
      400,
    );
    expect((await alertsDelete(req({ id: true }))).status).toBe(400);
    expect((await alertsDelete(req({ id: 0 }))).status).toBe(400);
    expect((await alertsDelete(req({ id: " " }))).status).toBe(400);
  });

  it("rejects boolean savings yearly values", async () => {
    expect((await savingsPost(req({ key: "fees", yearly: true }))).status).toBe(400);
    expect((await savingsPost(req({ key: "fees", yearly: " " }))).status).toBe(400);
  });
});
