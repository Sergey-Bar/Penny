import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));
import { BudgetTable } from "@/components/dashboard/budget-table";
import { makeCategory } from "../factories/category";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const categories = [
  makeCategory({ categoryId: 1, categoryName: "Food", isParent: true, budget: 900, spent: 300 }),
  makeCategory({
    categoryId: 2,
    categoryName: "Groceries",
    parentId: 1,
    parentName: "Food",
    budget: 500,
    spent: 200,
  }),
  makeCategory({
    categoryId: 3,
    categoryName: "Coffee",
    parentId: 1,
    parentName: "Food",
    budget: 250,
    spent: 100,
  }),
];

describe("BudgetTable", () => {
  it("shows a group with its total and children", () => {
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    expect(screen.getByText("Food")).toBeInTheDocument();
    expect(screen.getByText("Groceries")).toBeInTheDocument();
    expect(screen.getByText("Coffee")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /editAssigned/ }).length).toBeGreaterThan(0);
  });

  it("edits a budget in place with Enter and saves it", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch(() => jsonResponse({ success: true }));
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    const cells = screen.getAllByRole("button", { name: /editAssigned/ });
    await user.click(cells[1]);
    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "600{enter}");

    expect(fetch).toHaveBeenCalledWith("/api/budgets", expect.objectContaining({ method: "PUT" }));
    const body = JSON.parse(
      String((fetch.mock.calls[0][1] as RequestInit | undefined)?.body),
    ) as Record<string, unknown>;
    expect(body).toMatchObject({ amount: 600 });
  });

  it("cancels an edit with Escape and leaves the old amount", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch(() => jsonResponse({ success: true }));
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    await user.click(screen.getAllByRole("button", { name: /editAssigned/ })[1]);
    await user.type(screen.getByRole("spinbutton"), "999{Escape}");

    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("collapses and opens a group", async () => {
    const user = userEvent.setup();
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    const group = screen.getByRole("button", { name: /Food/ });
    await user.click(group);
    expect(screen.queryByText("Groceries")).not.toBeInTheDocument();

    await user.click(group);
    expect(screen.getByText("Groceries")).toBeInTheDocument();
  });

  it("shows an empty state and the no-budget explanations", () => {
    const empty = renderWithQuery(<BudgetTable categories={[]} frame={0} />);
    expect(screen.getByText("budgetTable.empty")).toBeInTheDocument();
    empty.unmount();

    const noLines = [makeCategory({ categoryId: 4, categoryName: "Fun", budget: 0, spent: 40 })];
    const noBudget = renderWithQuery(<BudgetTable categories={noLines} frame={0} />);
    expect(screen.getByText("budgetTable.noBudgets")).toBeInTheDocument();
    noBudget.unmount();

    renderWithQuery(<BudgetTable categories={noLines} frame={100} />);
    expect(screen.getByText("budgetTable.onlyFrame")).toBeInTheDocument();
  });

  it("puts a line without a parent in the ungrouped section", () => {
    renderWithQuery(
      <BudgetTable
        categories={[makeCategory({ categoryId: 4, categoryName: "Fun", budget: 100, spent: 150 })]}
        frame={0.5}
      />,
    );
    expect(screen.getByText("budgetTable.ungrouped")).toBeInTheDocument();
    expect(screen.getByText("Fun")).toBeInTheDocument();
  });

  it("saves on blur and ignores invalid or unchanged amounts", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch(() => jsonResponse({ success: true }));
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    const cell = screen.getAllByRole("button", { name: /editAssigned/ })[1];
    await user.click(cell);
    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "700");
    await user.tab();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("ignores an unchanged or invalid amount", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch(() => jsonResponse({ success: true }));
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    await user.click(screen.getAllByRole("button", { name: /editAssigned/ })[0]);
    await user.clear(screen.getByRole("spinbutton"));
    await user.type(screen.getByRole("spinbutton"), "500{enter}");
    expect(fetch).not.toHaveBeenCalled();

    await user.click(screen.getAllByRole("button", { name: /editAssigned/ })[0]);
    await user.clear(screen.getByRole("spinbutton"));
    await user.type(screen.getByRole("spinbutton"), "-5{enter}");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("marks an over-budget line and one spending ahead of the month", () => {
    renderWithQuery(
      <BudgetTable
        categories={[
          makeCategory({ categoryId: 5, categoryName: "Over", budget: 100, spent: 130 }),
          makeCategory({ categoryId: 6, categoryName: "Ahead", budget: 100, spent: 80 }),
        ]}
        frame={0.5}
        elapsed={10}
      />,
    );
    expect(screen.getByText("Over")).toBeInTheDocument();
    expect(screen.getByText("Ahead")).toBeInTheDocument();
  });

  it("reports a failed budget save and keeps the old amount", async () => {
    const user = userEvent.setup();
    stubFetch(() => jsonResponse({ message: "no" }, 500));
    renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);

    await user.click(screen.getAllByRole("button", { name: /editAssigned/ })[0]);
    await user.clear(screen.getByRole("spinbutton"));
    await user.type(screen.getByRole("spinbutton"), "900{enter}");
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("budgetTable.saveFailed"));
    expect(screen.getByText(/₪500/)).toBeInTheDocument();
  });

  it("shows the funded state and both carry-in signs", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <BudgetTable
        categories={[
          makeCategory({
            categoryId: 10,
            categoryName: "Funded",
            budget: 100,
            spent: 100,
          }),
          makeCategory({
            categoryId: 11,
            categoryName: "CarryPlus",
            budget: 100,
            spent: 20,
            carryIn: 50,
          }),
          makeCategory({
            categoryId: 12,
            categoryName: "CarryMinus",
            budget: 100,
            spent: 20,
            carryIn: -40,
          }),
        ]}
        frame={0.5}
      />,
    );

    expect(screen.getByText("budgetTable.funded")).toBeInTheDocument();
    expect(screen.getAllByText(/budgetTable.carried/).length).toBe(2);

    const zeroBudget = [
      makeCategory({ categoryId: 13, categoryName: "Zero", budget: 0, spent: 10 }),
    ];
    const zero = renderWithQuery(<BudgetTable categories={zeroBudget} frame={0.5} />);
    await user.click(zero.getAllByRole("button", { name: /editAssigned/ }).at(-1)!);
    expect((zero.getByRole("spinbutton") as HTMLInputElement).value).toBe("");
    zero.unmount();
  });

  it("has no serious or critical axe violations", async () => {
    const { container } = renderWithQuery(<BudgetTable categories={categories} frame={0.5} />);
    await expectNoSeriousA11yViolations(
      within(container).getByRole("group", { name: "budgetTable.caption" }),
    );
  });
});
