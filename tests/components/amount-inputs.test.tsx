import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransactionSheet } from "@/components/transactions/transaction-sheet";
import { BudgetForm } from "@/components/v3/budget-form";
import { CategoriesManager } from "@/components/v3/categories-manager";
import { BudgetInsightsCard } from "@/components/budget/budget-insights-card";
import type { Category } from "@/lib/types";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const food: Category = {
  id: 1,
  parentId: null,
  name: "Food",
  key: "food",
  color: "#81B482",
  icon: "utensils-crossed",
  kind: "expense",
  budgetMode: "budgeted",
  description: null,
  needType: "need",
  costType: "variable",
};

function bodyOf(fetchMock: ReturnType<typeof stubFetch>, url: string, method: string) {
  const call = fetchMock.mock.calls.find(
    ([input, init]) =>
      String(input) === url && (init as RequestInit | undefined)?.method === method,
  );
  return call ? JSON.parse(String((call[1] as RequestInit).body)) : undefined;
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("amount inputs accept grouped amounts", () => {
  it("saves 1,200 as 1200 shekels, not 1.20", async () => {
    const fetchMock = stubFetch((input, init) => {
      const url = String(input);
      if (url.startsWith("/api/preferences?key="))
        return jsonResponse({ value: null, revision: 1 });
      if (url.startsWith("/api/categories")) return jsonResponse([food]);
      if (url.startsWith("/api/transactions/owners"))
        return jsonResponse({ accountOwners: {}, accounts: [], summary: {} });
      if (url === "/api/transactions/manual" && init?.method === "POST")
        return jsonResponse({ id: 11 });
      return jsonResponse({});
    });
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={onOpenChange} txn={null} />);

    await user.type(await screen.findByLabelText("manualTxn.amount"), "1,200.50");
    await user.type(screen.getByLabelText("manualTxn.description"), "Rent");
    await user.click(screen.getByRole("button", { name: "manualTxn.saveExpense" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(bodyOf(fetchMock, "/api/transactions/manual", "POST")).toMatchObject({
      amount: 1200.5,
    });
  });

  it("v3 budget form accepts 1,000 and explains an amount it cannot read", async () => {
    stubFetch((input) =>
      String(input).startsWith("/api/v3/categories") ? jsonResponse([food]) : jsonResponse({}),
    );
    const user = userEvent.setup();
    renderWithQuery(<BudgetForm />);
    const amount = screen.getByLabelText("budgetForm.amount");

    await user.type(amount, "1,000");
    expect(amount).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.clear(amount);
    await user.type(amount, "abc");
    expect(amount).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("budgetForm.invalidAmount");
  });

  it("tag budgets read 1,000 and say why a duplicate or empty amount is refused", async () => {
    // The month has not loaded; the tag form works on its own.
    stubFetch(() => jsonResponse({ error: "offline" }, 500));
    const user = userEvent.setup();
    renderWithQuery(<BudgetInsightsCard />);

    await user.type(screen.getByLabelText("budgetInsights.tag"), "kids");
    await user.click(screen.getByRole("button", { name: /budgetInsights.add/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("budgetInsights.invalidAmount");

    await user.type(screen.getByLabelText("budgetInsights.amount"), "1,000");
    await user.click(screen.getByRole("button", { name: /budgetInsights.add/ }));
    expect(screen.getByText("kids")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("budgetInsights.tag"), "kids");
    await user.type(screen.getByLabelText("budgetInsights.amount"), "5");
    await user.click(screen.getByRole("button", { name: /budgetInsights.add/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("budgetInsights.duplicateTag");
  });
});

describe("v3 categories manager", () => {
  it("asks before deleting and only deletes after confirming", async () => {
    const fetchMock = stubFetch((input, init) => {
      if (init?.method === "DELETE")
        return jsonResponse({ success: true, unassignedTransactionCount: 0 });
      return String(input).startsWith("/api/v3/categories")
        ? jsonResponse([food])
        : jsonResponse({});
    });
    const user = userEvent.setup();
    renderWithQuery(<CategoriesManager />);

    await user.click(await screen.findByRole("button", { name: "v3Categories.delete" }));
    expect(await screen.findByText("v3Categories.confirmDeleteTitle")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);

    await user.click(screen.getByRole("button", { name: "common.delete" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(true),
    );
  });

  it("shows an error with a retry instead of the empty text when loading fails", async () => {
    stubFetch(() => jsonResponse({ error: "boom" }, 500));
    renderWithQuery(<CategoriesManager />);
    expect(await screen.findByRole("button", { name: "dataState.retry" })).toBeInTheDocument();
    expect(screen.queryByText("v3Categories.empty")).not.toBeInTheDocument();
  });
});
