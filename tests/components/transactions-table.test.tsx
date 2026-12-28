import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TransactionsTable } from "@/components/dashboard/transactions-table";
import type { Category, Integration, TransactionWithCategory } from "@/lib/types";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const baseProps = {
  transactions: [],
  total: 0,
  categories: [],
  integrations: [],
  loading: false,
  search: "",
  onSearchChange: vi.fn(),
  categoryFilter: [],
  onCategoryFilterChange: vi.fn(),
  accountFilter: [],
  onAccountFilterChange: vi.fn(),
  page: 1,
  onPageChange: vi.fn(),
  sortField: "date" as const,
  sortOrder: "desc" as const,
  onSortChange: vi.fn(),
};

function makeTxn(overrides: Partial<TransactionWithCategory> = {}): TransactionWithCategory {
  return {
    id: 1,
    accountNumber: "1001",
    date: "2026-01-05",
    processedDate: "2026-01-05",
    originalAmount: -10,
    originalCurrency: "ILS",
    chargedAmount: -10,
    chargedCurrency: "ILS",
    description: "Coffee",
    memo: null,
    type: "normal",
    status: "completed",
    identifier: null,
    installmentNumber: null,
    installmentTotal: null,
    categoryId: 1,
    categorySource: "user",
    aiConfidence: null,
    provider: "leumi",
    credentialId: null,
    accountLabel: "Checking",
    syncRunId: 1,
    kind: "expense",
    businessSharePct: 0,
    needsReview: false,
    createdAt: "2026-01-05T00:00:00.000Z",
    updatedAt: "2026-01-05T00:00:00.000Z",
    categoryName: "Food",
    categoryColor: "#f00",
    isExcluded: false,
    ...overrides,
  };
}

function makeCategory(
  id: number,
  name: string,
  kind: Category["kind"],
  parentId: number | null = null,
): Category {
  return {
    id,
    parentId,
    name,
    key: null,
    color: "#f00",
    icon: null,
    kind,
    budgetMode: "budgeted",
    description: null,
    needType: "need",
    costType: "variable",
  };
}

function makeIntegration(id: number, provider: string, label: string): Integration {
  return {
    id,
    provider,
    label,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    lastSyncAt: null,
    transactionCount: 0,
    requiresManualTwoFactor: false,
    hasTwoFactorToken: false,
  };
}

const categories = [
  makeCategory(1, "Food", "expense"),
  makeCategory(2, "Salary", "income"),
  makeCategory(3, "Groceries", "expense", 1),
];
const integrations = [
  makeIntegration(10, "leumi", "Checking"),
  makeIntegration(11, "cal", "Visa"),
  makeIntegration(12, "otherbank", "Other"),
];

function writeFetch(
  options: {
    editFails?: boolean;
    excludeFails?: boolean;
    manualFails?: boolean;
    ownerFails?: boolean;
  } = {},
) {
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method;
    if (url.startsWith("/api/categories")) return jsonResponse(categories);
    if (url.startsWith("/api/transactions/edit")) {
      if (options.editFails) return jsonResponse({ error: "edit failed" }, 500);
      return jsonResponse({ success: true, undoToken: "undo-1" });
    }
    if (method === "DELETE") return jsonResponse({ deleted: {} });
    if (url.includes("/exclude")) {
      if (options.excludeFails) return jsonResponse({ error: "exclude failed" }, 500);
      return jsonResponse({ success: true });
    }
    if (url.startsWith("/api/transactions/manual") && options.manualFails)
      return jsonResponse({ error: "manual failed" }, 500);
    if (url.startsWith("/api/transactions/") && method === "PATCH" && options.ownerFails)
      return jsonResponse({ error: "owner failed" }, 500);
    return jsonResponse({ success: true });
  });
}

describe("TransactionsTable", () => {
  it("renders one flat list when sorted by description and counts a single active filter", async () => {
    writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ id: 41, description: "Flat row" })]}
        total={1}
        sortField="description"
        accountFilter={[10]}
        onAccountFilterChange={vi.fn()}
      />,
    );
    expect(await screen.findByText("Flat row")).toBeInTheDocument();
    // One filter is active: the chip shows the count, not zero.
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
  });

  it("explains an empty table instead of rendering nothing", async () => {
    stubFetch(() => jsonResponse([]));
    renderWithQuery(<TransactionsTable {...baseProps} />);

    expect(await screen.findByText("transactions.emptyNoData")).toBeInTheDocument();
  });

  it("explains an empty filtered table and sends search changes to the page", async () => {
    const user = userEvent.setup();
    const onSearchChange = vi.fn();
    stubFetch(() => jsonResponse([]));
    const { rerender } = renderWithQuery(
      <TransactionsTable {...baseProps} onSearchChange={onSearchChange} />,
    );

    await user.type(screen.getByLabelText("transactions.search"), "coffee");
    expect(onSearchChange).toHaveBeenCalled();

    rerender(<TransactionsTable {...baseProps} search="coffee" onSearchChange={onSearchChange} />);
    expect(await screen.findByText("transactions.emptyWithFilters")).toBeInTheDocument();
  });

  it("shows loading rows while a page is in flight", () => {
    stubFetch(() => jsonResponse([]));
    const { container } = renderWithQuery(<TransactionsTable {...baseProps} loading />);

    expect(container.querySelectorAll("[data-slot='skeleton']").length).toBeGreaterThan(0);
  });

  it("renders day groups, status badges, split rows, foreign amounts and installments", async () => {
    writeFetch();
    const rows = [
      makeTxn({
        id: 1,
        description: "Coffee",
        chargedAmount: -20,
        needsReview: true,
        aiConfidence: 4,
        memo: "Team lunch",
        tags: ["work"],
      }),
      makeTxn({
        id: 2,
        description: "Salary",
        date: "2026-01-06",
        kind: "income",
        chargedAmount: 9000,
        categoryId: 2,
        categoryName: "Salary",
      }),
      makeTxn({
        id: 3,
        description: "Groceries",
        date: "2026-01-06",
        chargedAmount: -120,
        allocations: [
          { categoryId: 3, amount: -70 },
          { categoryId: 1, amount: -50 },
        ],
      }),
      makeTxn({
        id: 4,
        description: "Hotel",
        chargedAmount: -400,
        originalAmount: -110,
        originalCurrency: "USD",
      }),
      makeTxn({
        id: 5,
        description: "Cash shop",
        provider: "manual",
        chargedAmount: -30,
      }),
      makeTxn({
        id: 6,
        description: "Laptop",
        type: "installments",
        installmentNumber: 2,
        installmentTotal: 6,
        chargedAmount: -300,
      }),
      makeTxn({ id: 7, description: "Old charge", isExcluded: true, chargedAmount: -15 }),
      makeTxn({
        id: 8,
        description: "Bonus",
        date: "2026-01-13",
        kind: "income",
        chargedAmount: 500,
        categoryId: 2,
        categoryName: "Salary",
      }),
      makeTxn({
        id: 9,
        description: "Rent",
        date: "2026-01-20",
        chargedAmount: -800,
      }),
      makeTxn({
        id: 10,
        description: "Move to savings",
        date: "2026-01-27",
        kind: "transfer",
        chargedAmount: -1000,
        categoryName: null,
      }),
      makeTxn({
        id: 11,
        description: "Bank row",
        date: "2026-01-27",
        accountLabel: null,
        chargedAmount: -5,
      }),
    ];

    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={rows}
        total={11}
        categories={categories}
        integrations={integrations}
        members={[
          { id: "m1", name: "Dana", role: "me", birthYear: null },
          { id: "m2", name: "Omer", role: "partner", birthYear: null },
        ]}
        allTags={["work"]}
        onTagClick={vi.fn()}
      />,
    );

    expect(screen.getByText("Coffee")).toBeInTheDocument();
    expect(screen.getAllByText("Salary").length).toBeGreaterThan(0);
    expect(screen.getByText("transactions.rowReview")).toBeInTheDocument();
    expect(screen.getByText("Team lunch")).toBeInTheDocument();
    expect(screen.getByText("manualTxn.manualBadge")).toBeInTheDocument();
    expect(screen.getByText("transactions.splitCount")).toBeInTheDocument();
    expect(screen.getByText("transactions.rowInstallment")).toBeInTheDocument();
    expect(screen.getAllByText(/110\.00/).length).toBeGreaterThan(0);
    expect(screen.getByText("transactions.countChip")).toBeInTheDocument();
  });

  it("approves a flagged row and changes its kind, visibility and merchant exclusion", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ needsReview: true })]}
        total={1}
        categories={categories}
        integrations={integrations}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowApprove" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/1",
      expect.objectContaining({ method: "PATCH" }),
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "transactions.markAsIncome" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/1",
      expect.objectContaining({ method: "PATCH" }),
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "transactions.excludeAction" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/1/exclude",
      expect.objectContaining({ method: "POST" }),
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "transactions.excludeMerchantAction" }),
    );
    const excludeBodies = fetch.mock.calls
      .filter(([input]) => String(input).includes("/exclude"))
      .map(([, init]) => JSON.parse(String((init as RequestInit | undefined)?.body)));
    expect(excludeBodies).toContainEqual({ excluded: true, alwaysForMerchant: true });
  });

  it("includes a previously excluded row and opens the split editor", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ isExcluded: true })]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "transactions.includeAction" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/1/exclude",
      expect.objectContaining({ method: "POST" }),
    );
    const includeBody = JSON.parse(
      String(
        (
          fetch.mock.calls.find(([input]) => String(input).includes("/exclude"))?.[1] as
            RequestInit | undefined
        )?.body,
      ),
    );
    expect(includeBody).toMatchObject({ excluded: false });

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "transactions.splitCategories" }));
    expect(await screen.findByText("split.splitExpenseAcrossCategories")).toBeInTheDocument();
  });

  it("filters by category and account, selects all, and clears filters", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onCategoryFilterChange = vi.fn();
    const onAccountFilterChange = vi.fn();
    const onPageChange = vi.fn();

    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        categoryFilter={[1]}
        accountFilter={[10]}
        onCategoryFilterChange={onCategoryFilterChange}
        onAccountFilterChange={onAccountFilterChange}
        onPageChange={onPageChange}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
        integrations={integrations}
      />,
    );

    await user.click(screen.getByTitle(/^transactions\.filterCategory:/));
    const option = await screen.findByRole("checkbox", { name: /Salary/ });
    // The multi-filter owns the scrollport. A nested overscroll-contain traps the wheel.
    const list = option.closest("[aria-live=polite]");
    expect(list).toBeTruthy();
    expect(list).not.toHaveClass("overscroll-contain");
    expect(list?.parentElement).toHaveClass("overflow-y-auto");
    await user.click(option);
    expect(onCategoryFilterChange).toHaveBeenCalled();

    await user.click(screen.getByTitle(/^transactions\.filterAccount:/));
    await user.click(await screen.findByRole("checkbox", { name: /Visa/ }));
    expect(onAccountFilterChange).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "transactions.filterClear" }));
    expect(onCategoryFilterChange).toHaveBeenCalledWith([]);
    expect(onAccountFilterChange).toHaveBeenCalledWith([]);
    expect(onPageChange).toHaveBeenCalledWith(0);
  });

  it("names the ascending direction and counts an account filter", async () => {
    writeFetch();
    const onSortChange = vi.fn();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        accountFilter={[10]}
        sortOrder="asc"
        isFetching
        onSortChange={onSortChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "transactions.sortAsc" }));
    expect(onSortChange).toHaveBeenCalledWith("date");
    expect(screen.getByRole("button", { name: /transactions\.filters/ })).toHaveTextContent("1");
  });

  it("sorts by field and flips the direction", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onSortChange = vi.fn();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
        onSortChange={onSortChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.sortDesc" }));
    expect(onSortChange).toHaveBeenCalledWith("date");

    await user.selectOptions(screen.getByRole("combobox"), "description");
    expect(onSortChange).toHaveBeenCalledWith("description");
  });

  it("pages forward and back when the result set spans more than one page", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onPageChange = vi.fn();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={120}
        page={1}
        categories={categories}
        onPageChange={onPageChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.next" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    await user.click(screen.getByRole("button", { name: "transactions.previous" }));
    expect(onPageChange).toHaveBeenCalledWith(0);
  });

  it("categorizes, tags, excludes and deletes selected rows from the bulk toolbar", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    const rows = [
      makeTxn({ id: 1, description: "One", provider: "manual" }),
      makeTxn({ id: 2, description: "Two", provider: "manual" }),
    ];
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={rows}
        total={2}
        categories={categories}
        integrations={integrations}
      />,
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    expect(screen.getByText(/transactions\.selected/)).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText("transactions.categoryForSelectedTransactions"),
      "3",
    );
    await user.click(screen.getByRole("button", { name: "transactions.categorizeSelected" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/edit",
      expect.objectContaining({ method: "POST" }),
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    await user.type(screen.getByLabelText("manualTxn.bulkTagLabel"), "holiday");
    await user.click(screen.getByRole("button", { name: "manualTxn.bulkTag" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/1",
      expect.objectContaining({ method: "PATCH" }),
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    await user.click(screen.getByRole("button", { name: "manualTxn.bulkExclude" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/manual?id=1",
      expect.objectContaining({ method: "PATCH" }),
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    await user.click(screen.getByRole("button", { name: /manualTxn\.bulkDelete/ }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/manual?id=1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("opens the edit sheet from a row and the add button", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onEdit = vi.fn();
    const onAdd = vi.fn();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
        onEdit={onEdit}
        onAdd={onAdd}
      />,
    );

    await user.click(screen.getByRole("button", { name: "manualTxn.editRow" }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    await user.click(screen.getByRole("button", { name: "manualTxn.addTitle" }));
    expect(onAdd).toHaveBeenCalled();
  });

  it("clears the selection when the page of rows changes", async () => {
    const user = userEvent.setup();
    writeFetch();
    const { rerender } = renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ id: 1 }), makeTxn({ id: 2 })]}
        total={2}
        categories={categories}
      />,
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    expect(screen.getByText(/transactions\.selected/)).toBeInTheDocument();
    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    expect(screen.queryByText(/transactions\.selected/)).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("transactions.selectThisPage"));

    rerender(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ id: 3 })]}
        total={1}
        categories={categories}
      />,
    );

    await waitFor(() =>
      expect(screen.queryByText(/transactions\.selected/)).not.toBeInTheDocument(),
    );
  });

  it("keeps a failed category edit open for another try", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch({ editFails: true });
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Food" }));
    await user.click(await screen.findByRole("button", { name: "Groceries" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/edit",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(screen.getByRole("button", { name: "Food" })).toBeInTheDocument();
  });

  it("keeps the selection after a bulk write fails and ignores an empty tag", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch({ manualFails: true });
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[
          makeTxn({ id: 1, provider: "manual" }),
          makeTxn({ id: 2, provider: "manual" }),
        ]}
        total={2}
        categories={categories}
      />,
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    const tagInput = screen.getByLabelText("manualTxn.bulkTagLabel");
    fireEvent.submit(tagInput.closest("form")!);
    expect(
      fetch.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/transactions/1" &&
          (init as RequestInit | undefined)?.method === "PATCH",
      ),
    ).toBe(false);

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    await user.click(screen.getByRole("button", { name: "manualTxn.bulkExclude" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/manual?id=1",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    expect(screen.getByText(/transactions\.selected/)).toBeInTheDocument();
  });

  it("assigns one owner to all selected rows", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[
          makeTxn({ id: 1, provider: "manual" }),
          makeTxn({ id: 2, provider: "manual" }),
        ]}
        total={2}
        categories={categories}
        members={[
          { id: "m1", name: "Dana", role: "me" as const, birthYear: null },
          { id: "m2", name: "Omer", role: "me" as const, birthYear: null },
        ]}
      />,
    );

    await user.click(screen.getByLabelText("transactions.selectThisPage"));
    await user.selectOptions(screen.getByLabelText("manualTxn.bulkOwnerLabel"), "m1");

    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/1" &&
            (init as RequestInit | undefined)?.method === "PATCH" &&
            JSON.parse(String((init as RequestInit).body)).owner === "m1",
        ),
      ).toBe(true),
    );
  });

  it("changes and reports a failure for a row owner", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    const members = [
      { id: "m1", name: "Dana", role: "me" as const, birthYear: null },
      { id: "m2", name: "Omer", role: "me" as const, birthYear: null },
    ];
    const { rerender } = renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ id: 1 })]}
        total={1}
        categories={categories}
        members={members}
      />,
    );

    // The owner is asked only of a picked row.
    expect(screen.queryByLabelText("tags.ownerLabel")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("transactions.selectRow"));
    await user.selectOptions(screen.getByLabelText("tags.ownerLabel"), "m1");
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/1" &&
            JSON.parse(String((init as RequestInit | undefined)?.body)).owner === "m1",
        ),
      ).toBe(true),
    );

    const failFetch = writeFetch({ ownerFails: true });
    rerender(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ id: 2 })]}
        total={1}
        categories={categories}
        members={members}
      />,
    );
    await user.click(screen.getByLabelText("transactions.selectRow"));
    await user.selectOptions(screen.getByLabelText("tags.ownerLabel"), "m2");
    await waitFor(() =>
      expect(
        failFetch.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/2" &&
            (init as RequestInit | undefined)?.method === "PATCH",
        ),
      ).toBe(true),
    );
  });

  it("reports an exclusion failure from the row menu", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch({ excludeFails: true });
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "transactions.excludeAction" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/1/exclude",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(screen.getByText("Coffee")).toBeInTheDocument();
  });

  it("shows any/one/many filter labels and clears selections from the popovers", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onCategoryFilterChange = vi.fn();
    const onAccountFilterChange = vi.fn();
    const { rerender } = renderWithQuery(
      <TransactionsTable
        {...baseProps}
        categoryFilter={[1, 2]}
        accountFilter={[10, 11]}
        onCategoryFilterChange={onCategoryFilterChange}
        onAccountFilterChange={onAccountFilterChange}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
        integrations={integrations}
      />,
    );

    expect(
      screen.getByTitle(/filterCategory: transactions\.filterSelectedCount/),
    ).toBeInTheDocument();
    expect(
      screen.getByTitle(/filterAccount: transactions\.filterSelectedCount/),
    ).toBeInTheDocument();

    rerender(
      <TransactionsTable
        {...baseProps}
        categoryFilter={[999]}
        accountFilter={[999]}
        onCategoryFilterChange={onCategoryFilterChange}
        onAccountFilterChange={onAccountFilterChange}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
        integrations={integrations}
      />,
    );

    expect(screen.getByTitle(/filterCategory: transactions\.filterAny/)).toBeInTheDocument();
    expect(screen.getByTitle(/filterAccount: transactions\.filterAny/)).toBeInTheDocument();

    rerender(
      <TransactionsTable
        {...baseProps}
        categoryFilter={[]}
        accountFilter={[10]}
        onCategoryFilterChange={onCategoryFilterChange}
        onAccountFilterChange={onAccountFilterChange}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
        integrations={integrations}
      />,
    );
    expect(screen.getByTitle(/filterCategory: transactions\.filterAny/)).toBeInTheDocument();

    await user.click(screen.getByTitle(/filterAccount:/));
    await user.click(await screen.findByRole("checkbox", { name: /Checking/ }));
    expect(onAccountFilterChange).toHaveBeenCalledWith([]);
    await user.click(screen.getByRole("button", { name: "transactions.filterSelectAll" }));
    expect(onAccountFilterChange).toHaveBeenCalledWith([10, 12, 11]);
    await user.click(screen.getByRole("button", { name: "transactions.filterClearSelection" }));
    expect(onAccountFilterChange).toHaveBeenCalledWith([]);

    await user.click(screen.getByTitle(/filterAccount:/));
    await user.click(screen.getByTitle(/filterCategory:/));
    await user.click(screen.getByRole("button", { name: "transactions.filterSelectAll" }));
    expect(onCategoryFilterChange).toHaveBeenCalledWith(expect.arrayContaining([2, 3]));
    await user.click(screen.getByRole("button", { name: "transactions.filterClearSelection" }));
    expect(onCategoryFilterChange).toHaveBeenCalledWith([]);
  });

  it("folds the filter bar open and closed", async () => {
    const user = userEvent.setup();
    writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    const filters = screen.getByRole("button", { name: "transactions.filters" });
    expect(filters).toHaveAttribute("aria-expanded", "false");
    await user.click(filters);
    expect(filters).toHaveAttribute("aria-expanded", "true");
    await user.click(filters);
    expect(filters).toHaveAttribute("aria-expanded", "false");
  });

  it("opens the new-category dialog from a row and closes it", async () => {
    const user = userEvent.setup();
    writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Food" }));
    await user.click(
      await screen.findByRole("button", { name: "settings.categories.newCategoryButton" }),
    );
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "common.cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("remembers a category, undoes it, and clears a row selection", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Food" }));
    await user.click(await screen.findByRole("button", { name: "Groceries" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/edit",
        expect.objectContaining({ method: "POST" }),
      ),
    );

    const remember = screen.getByRole("checkbox", {
      name: "transactions.rememberCategoryForFuture",
    });
    await user.click(remember);
    expect(remember).toBeChecked();

    await user.click(screen.getByRole("button", { name: "transactions.undoLastEdit" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/edit" &&
            JSON.parse(String((init as RequestInit | undefined)?.body)).undo === "undo-1",
        ),
      ).toBe(true),
    );

    const rowCheckbox = screen.getAllByLabelText("transactions.selectRow")[0]!;
    await user.click(rowCheckbox);
    expect(screen.getByText(/transactions\.selected/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "transactions.filterClearSelection" }));
    expect(screen.queryByText(/transactions\.selected/)).not.toBeInTheDocument();

    await user.click(rowCheckbox);
    expect(screen.getByText(/transactions\.selected/)).toBeInTheDocument();
    await user.click(rowCheckbox);
    expect(screen.queryByText(/transactions\.selected/)).not.toBeInTheDocument();
  });

  it("opens the edit sheet from a row tap and the row menu", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onEdit = vi.fn();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ memo: "Team lunch" })]}
        total={1}
        categories={categories}
        onEdit={onEdit}
      />,
    );

    await user.click(screen.getByText("Team lunch"));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "manualTxn.editTitle" }));
    expect(onEdit).toHaveBeenCalledTimes(2);
  });

  it("deletes a manual row from its menu", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ provider: "manual" })]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "manualTxn.delete" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/manual?id=1",
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
  });

  it("saves a split from the split editor", async () => {
    const user = userEvent.setup();
    const fetch = writeFetch();
    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn({ chargedAmount: -10 })]}
        total={1}
        categories={[makeCategory(3, "Groceries", "expense")]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "transactions.rowActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "transactions.splitCategories" }));
    const amounts = await screen.findAllByRole("spinbutton");
    fireEvent.change(amounts[0]!, { target: { value: "6" } });
    fireEvent.change(amounts[1]!, { target: { value: "4" } });
    const save = screen.getByRole("button", { name: "split.saveSplit" });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.submit(save.closest("form")!);

    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/edit" &&
            Array.isArray(JSON.parse(String((init as RequestInit | undefined)?.body)).splits),
        ),
      ).toBe(true),
    );
    await waitFor(() => expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument());
  });

  it("counts a category-only filter, shows ascending sort controls, and dims while refetching", async () => {
    const user = userEvent.setup();
    writeFetch();
    const onSortChange = vi.fn();
    const { container } = renderWithQuery(
      <TransactionsTable
        {...baseProps}
        categoryFilter={[1]}
        accountFilter={[]}
        sortField="date"
        sortOrder="asc"
        onSortChange={onSortChange}
        isFetching
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "transactions.sortAsc" }));
    expect(onSortChange).toHaveBeenCalledWith("date");
    expect(container.querySelector(".opacity-60")).toBeTruthy();
  });

  it("keeps the loading skeletons while fetching in the background", () => {
    stubFetch(() => jsonResponse([]));
    const { container } = renderWithQuery(<TransactionsTable {...baseProps} loading isFetching />);

    expect(container.querySelectorAll("[data-slot='skeleton']").length).toBeGreaterThan(0);
  });

  it("creates a new category from a row and assigns it to the transaction", async () => {
    const user = userEvent.setup();
    const created = makeCategory(9, "Coffee", "expense");
    const fetch = stubFetch((input, init) => {
      const url = String(input);
      if (url.startsWith("/api/categories") && init?.method === "POST") {
        return jsonResponse(created, 201);
      }
      if (url.startsWith("/api/categories")) return jsonResponse(categories);
      if (url.startsWith("/api/transactions/edit")) {
        return jsonResponse({ success: true, undoToken: "undo-1" });
      }
      return jsonResponse({ success: true });
    });

    renderWithQuery(
      <TransactionsTable
        {...baseProps}
        transactions={[makeTxn()]}
        total={1}
        categories={categories}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Food" }));
    await user.click(
      await screen.findByRole("button", { name: "settings.categories.newCategoryButton" }),
    );
    await user.type(await screen.findByLabelText("settings.categories.newGroupName"), "Coffee");
    await user.click(screen.getByRole("button", { name: "settings.categories.createButton" }));

    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/transactions/edit" &&
            (init as RequestInit | undefined)?.method === "POST" &&
            JSON.parse(String((init as RequestInit).body)).categoryId === 9,
        ),
      ).toBe(true),
    );
  });

  it("has no serious or critical axe violations", async () => {
    stubFetch(() => jsonResponse([]));
    const { container } = renderWithQuery(<TransactionsTable {...baseProps} />);
    await screen.findByText("transactions.emptyNoData");

    await expectNoSeriousA11yViolations(container);
  });
});

it("shows signed selection totals per currency, pending and omitted rows only while selected", async () => {
  const user = userEvent.setup();
  const rows = [
    makeTxn({ id: 1, chargedAmount: -0.1 }),
    makeTxn({ id: 2, chargedAmount: -0.2, status: "pending" }),
    makeTxn({ id: 3, chargedAmount: 4, kind: "income", chargedCurrency: "USD" }),
    makeTxn({ id: 4, isExcluded: true }),
    makeTxn({ id: 5, kind: "transfer" }),
  ];
  renderWithQuery(<TransactionsTable {...baseProps} transactions={rows} total={rows.length} />);
  const selectAll = screen.getByLabelText("transactions.selectThisPage");
  await user.click(selectAll);
  const totals = screen.getByRole("group", { name: "transactions.selectionTotals" });
  expect(totals).toHaveTextContent("householdHub.householdShare");
  expect(totals).toHaveTextContent("transactions.includedPending");
  expect(totals).toHaveTextContent("transactions.omittedRows");
  const values = Array.from(totals.querySelectorAll('bdi[dir="ltr"]'), (el) =>
    el.textContent?.replace(/\u2212/g, "-").replace(/[^0-9+.-]/g, ""),
  );
  expect(values).toEqual(["0.00", "-0.30", "-0.30", "+4.00", "0.00", "+4.00"]);
  expect(totals).toHaveTextContent("USD");
  await user.click(selectAll);
  expect(totals).not.toBeInTheDocument();
});

it("keeps a linked tag available, switches it and clears it with the other filters", async () => {
  const user = userEvent.setup();
  const onTagClick = vi.fn();
  renderWithQuery(
    <TransactionsTable
      {...baseProps}
      allTags={["holiday"]}
      tagFilter="linked"
      onTagClick={onTagClick}
    />,
  );
  const select = screen.getByLabelText("tags.allTags");
  expect(select).toHaveValue("linked");
  await user.selectOptions(select, "holiday");
  expect(onTagClick).toHaveBeenCalledWith("holiday");
  await user.click(screen.getByLabelText("transactions.filterClear"));
  expect(onTagClick).toHaveBeenLastCalledWith("");
});
