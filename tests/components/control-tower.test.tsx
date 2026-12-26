import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ControlTower } from "@/components/control/control-tower";
import type { TransactionWithCategory } from "@/lib/types";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const transaction: TransactionWithCategory = {
  id: 1,
  accountNumber: "123",
  date: "2026-01-02",
  processedDate: "2026-01-03",
  originalAmount: -12.34,
  originalCurrency: "ILS",
  chargedAmount: -12.34,
  chargedCurrency: "ILS",
  description: "Supermarket",
  memo: null,
  type: "normal",
  status: "completed",
  identifier: null,
  installmentNumber: null,
  installmentTotal: null,
  categoryId: 1,
  categorySource: "user",
  aiConfidence: null,
  provider: "hapoalim",
  credentialId: null,
  accountLabel: "Checking",
  syncRunId: 1,
  kind: "expense",
  businessSharePct: 0,
  needsReview: true,
  createdAt: "2026-01-02T10:00:00Z",
  updatedAt: "2026-01-02T10:00:00Z",
  categoryName: "Groceries",
  categoryColor: "#1f7a5c",
  isExcluded: false,
  owner: "shared",
  tags: [],
};

function stubTower() {
  return stubFetch((input, init) => {
    const url = String(input);
    if (url.startsWith("/api/transactions?")) {
      return jsonResponse({ transactions: [transaction], total: 1 });
    }
    if (url.startsWith("/api/categories")) {
      return jsonResponse([
        { id: 1, name: "Groceries", color: "#1f7a5c", kind: "expense" },
        { id: 2, name: "Salary", color: "#2b5f8a", kind: "income" },
      ]);
    }
    if (url.startsWith("/api/preferences") && init?.method === "PUT") {
      return jsonResponse({ revision: 2 });
    }
    if (url.startsWith("/api/preferences")) {
      return jsonResponse({ value: [], revision: 1 });
    }
    if (url.includes("/exclude")) {
      return jsonResponse({ success: true });
    }
    return jsonResponse({});
  });
}

describe("ControlTower", () => {
  it("renders the grid, selects a row and hides it", async () => {
    const fetchMock = stubTower();
    const view = renderWithQuery(<ControlTower />);

    expect(await screen.findByText("Supermarket")).toBeInTheDocument();
    expect(screen.getByText("controlTower.colDate")).toBeInTheDocument();
    expect(screen.getByText("controlTower.colAmount")).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("controlTower.selected Supermarket"));
    expect(await screen.findByText(/1 controlTower.selected/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "controlTower.exclude" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transactions/1/exclude",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ excluded: true, alwaysForMerchant: false }),
        }),
      ),
    );

    await expectNoSeriousA11yViolations(view.container);
  });

  it("searches and filters transfers without an apply button", async () => {
    const fetchMock = stubTower();
    renderWithQuery(<ControlTower />);
    const search = await screen.findByPlaceholderText("controlTower.searchPlaceholder");
    await userEvent.type(search, "market");
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("search=market"))).toBe(
        true,
      ),
    );
    await userEvent.click(screen.getByText("controlTower.transfer"));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("kind=transfer"))).toBe(
        true,
      ),
    );
  });
});
