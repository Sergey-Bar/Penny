import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransactionSheet } from "@/components/transactions/transaction-sheet";
import type { Category, TransactionWithCategory } from "@/lib/types";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const categories: Category[] = [
  {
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
  },
  {
    id: 2,
    parentId: null,
    name: "Salary",
    key: "salary",
    color: "#4C8BF5",
    icon: "banknote",
    kind: "income",
    budgetMode: "tracking",
    description: null,
    needType: "need",
    costType: "fixed",
  },
];

function makeTxn(overrides: Partial<TransactionWithCategory> = {}): TransactionWithCategory {
  return {
    id: 9,
    accountNumber: "cash",
    date: "2026-01-05",
    processedDate: "2026-01-05",
    originalAmount: -42,
    originalCurrency: "ILS",
    chargedAmount: -42,
    chargedCurrency: "ILS",
    description: "Coffee",
    memo: "Old note",
    type: "normal",
    status: "completed",
    identifier: null,
    installmentNumber: null,
    installmentTotal: null,
    categoryId: 1,
    categorySource: "user",
    aiConfidence: null,
    provider: "manual",
    credentialId: null,
    accountLabel: null,
    syncRunId: 1,
    kind: "expense",
    businessSharePct: 0,
    needsReview: false,
    createdAt: "2026-01-05T00:00:00.000Z",
    updatedAt: "2026-01-05T00:00:00.000Z",
    categoryName: "Food",
    categoryColor: "#81B482",
    isExcluded: false,
    ...overrides,
  };
}

interface SheetOptions {
  saveError?: boolean;
}

function sheetFetch(options: SheetOptions = {}) {
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/preferences?key=")) return jsonResponse({ value: null, revision: 1 });
    if (url === "/api/preferences" && method === "PUT") return jsonResponse({ revision: 2 });
    if (url.startsWith("/api/categories")) return jsonResponse(categories);
    if (url.startsWith("/api/transactions/owners"))
      return jsonResponse({
        accountOwners: {},
        accounts: [{ accountNumber: "1234", label: "Checking", provider: "leumi" }],
        summary: {},
      });
    if (url === "/api/transactions/manual" && method === "POST") {
      if (options.saveError) return jsonResponse({ error: "failed" }, 400);
      return jsonResponse({ id: 11 });
    }
    if (url.startsWith("/api/transactions/manual?") && method === "PATCH")
      return jsonResponse({ success: true });
    if (url.startsWith("/api/transactions/manual?") && method === "DELETE")
      return jsonResponse({ deleted: {} });
    if (/^\/api\/transactions\/\d+\/receipts$/.test(url)) return jsonResponse({ receipts: [] });
    if (/^\/api\/transactions\/\d+\/shares$/.test(url)) return jsonResponse({ shares: [] });
    if (/^\/api\/transactions\/\d+\/payback$/.test(url))
      return jsonResponse({ links: [], candidates: [], coveredAbs: 0 });
    return jsonResponse({});
  });
}

function requestBody(fetchMock: ReturnType<typeof sheetFetch>, url: string, method: string) {
  const call = fetchMock.mock.calls.find(
    ([input, init]) =>
      String(input) === url && (init as RequestInit | undefined)?.method === method,
  );
  return JSON.parse(String((call?.[1] as RequestInit | undefined)?.body));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TransactionSheet manual entry", () => {
  it("flags an amount that is not a positive number and clears the warning once fixed", async () => {
    sheetFetch();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={vi.fn()} txn={null} />);

    const amount = await screen.findByLabelText("manualTxn.amount");
    await user.type(amount, "0");

    expect(await screen.findByRole("alert")).toHaveTextContent("manualTxn.invalidAmount");
    expect(amount).toHaveAttribute("aria-invalid", "true");

    await user.clear(amount);
    await user.type(amount, "42.5");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(amount).toHaveAttribute("aria-invalid", "false");
  });

  it("creates an expense with the typed fields and closes the sheet", async () => {
    const fetchMock = sheetFetch();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={onOpenChange} txn={null} />);

    const amount = await screen.findByLabelText("manualTxn.amount");
    await user.type(amount, "42.50");
    await user.type(screen.getByLabelText("manualTxn.description"), "Coffee");
    await user.click(screen.getByRole("button", { name: "manualTxn.saveExpense" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(requestBody(fetchMock, "/api/transactions/manual", "POST")).toMatchObject({
      kind: "expense",
      amount: 42.5,
      description: "Coffee",
      account: "cash",
      categoryId: null,
    });
  });

  it("supports an income entry submitted from the keyboard", async () => {
    const fetchMock = sheetFetch();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={vi.fn()} txn={null} />);

    await screen.findByLabelText("manualTxn.amount");
    await user.click(screen.getByRole("radio", { name: "manualTxn.income" }));
    await user.type(screen.getByLabelText("manualTxn.amount"), "9000");
    await user.type(screen.getByLabelText("manualTxn.description"), "Salary{enter}");

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/transactions/manual")).toBe(
        true,
      ),
    );
    expect(requestBody(fetchMock, "/api/transactions/manual", "POST")).toMatchObject({
      kind: "income",
      amount: 9000,
      description: "Salary",
    });
  });

  it("edits a manual row, patches only its fields and closes on success", async () => {
    const fetchMock = sheetFetch();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={onOpenChange} txn={makeTxn()} />);

    const description = await screen.findByLabelText("manualTxn.description");
    expect(description).toHaveValue("Coffee");
    expect(screen.getByLabelText("manualTxn.amount")).toHaveValue("42");

    await user.clear(description);
    await user.type(description, "Tea");
    await user.click(screen.getByRole("button", { name: "manualTxn.save" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(requestBody(fetchMock, "/api/transactions/manual?id=9", "PATCH")).toMatchObject({
      description: "Tea",
      kind: "expense",
      amount: 42,
    });
  });

  it("deletes a manual row after a second confirmation", async () => {
    const fetchMock = sheetFetch();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={onOpenChange} txn={makeTxn()} />);

    await screen.findByLabelText("manualTxn.description");
    await user.click(screen.getByRole("button", { name: "manualTxn.delete" }));
    await user.click(screen.getByRole("button", { name: "manualTxn.confirmDelete" }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/manual?id=9" &&
            (init as RequestInit | undefined)?.method === "DELETE",
        ),
      ).toBe(true),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("keeps a bank row's amount and date locked and offers no delete", async () => {
    sheetFetch();
    renderWithQuery(
      <TransactionSheet
        open
        onOpenChange={vi.fn()}
        txn={makeTxn({ provider: "leumi", description: "Bank charge" })}
      />,
    );

    expect(await screen.findByText("manualTxn.bankLock")).toBeInTheDocument();
    expect(screen.getByLabelText("manualTxn.amount")).toBeDisabled();
    expect(screen.getByLabelText("manualTxn.date")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "manualTxn.delete" })).not.toBeInTheDocument();
  });

  it("keeps the sheet open and allows another try when the save fails", async () => {
    const fetchMock = sheetFetch({ saveError: true });
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<TransactionSheet open onOpenChange={onOpenChange} txn={null} />);

    await screen.findByLabelText("manualTxn.amount");
    await user.type(screen.getByLabelText("manualTxn.amount"), "42.5");
    await user.type(screen.getByLabelText("manualTxn.description"), "Coffee");
    await user.click(screen.getByRole("button", { name: "manualTxn.saveExpense" }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/transactions/manual")).toBe(
        true,
      ),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "manualTxn.saveExpense" })).toBeEnabled(),
    );
  });

  it("opens as a bottom sheet on a phone viewport", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: true,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    sheetFetch();
    renderWithQuery(<TransactionSheet open onOpenChange={vi.fn()} txn={null} />);

    await screen.findByLabelText("manualTxn.amount");
    expect(document.querySelector('[data-slot="sheet-content"]')).toHaveAttribute(
      "data-side",
      "bottom",
    );
  });

  it("has no serious or critical axe violations", async () => {
    sheetFetch();
    renderWithQuery(<TransactionSheet open onOpenChange={vi.fn()} txn={null} />);
    await screen.findByLabelText("manualTxn.amount");

    await expectNoSeriousA11yViolations(document.body);
  });
});
