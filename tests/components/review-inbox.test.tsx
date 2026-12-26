import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewInbox } from "@/components/transactions/review-inbox";
import type { TransactionWithCategory } from "@/lib/types";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

type ToastMock = ReturnType<typeof vi.fn> & {
  success: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
};

const toastMock = vi.hoisted(() => {
  const fn = vi.fn() as ToastMock;
  fn.success = vi.fn();
  fn.error = vi.fn();
  return fn;
});

vi.mock("sonner", () => ({ toast: toastMock }));

afterEach(() => {
  vi.clearAllMocks();
});

function makeRow(overrides: Partial<TransactionWithCategory> = {}): TransactionWithCategory {
  return {
    id: 7,
    accountNumber: "1001",
    date: "2026-01-05",
    processedDate: "2026-01-05",
    originalAmount: -42,
    originalCurrency: "ILS",
    chargedAmount: -42,
    chargedCurrency: "ILS",
    description: "Coffee",
    memo: null,
    type: "normal",
    status: "completed",
    identifier: null,
    installmentNumber: null,
    installmentTotal: null,
    categoryId: 2,
    categorySource: "ai",
    aiConfidence: 0.6,
    provider: "leumi",
    credentialId: null,
    accountLabel: "Checking",
    syncRunId: 1,
    kind: "expense",
    businessSharePct: 0,
    needsReview: true,
    createdAt: "2026-01-05T00:00:00.000Z",
    updatedAt: "2026-01-05T00:00:00.000Z",
    categoryName: "Restaurants",
    categoryColor: "#fff",
    isExcluded: false,
    ...overrides,
  };
}

const categories = [
  { id: 2, parentId: null, name: "Restaurants", color: "#fff", kind: "expense" as const },
  { id: 3, parentId: null, name: "Groceries", color: "#0f0", kind: "expense" as const },
  { id: 4, parentId: null, name: "Salary", color: "#00f", kind: "income" as const },
];

function reviewFetch(rows: TransactionWithCategory[]) {
  return stubFetch((input, init) => {
    const url = String(input);
    if (url.startsWith("/api/categories")) return jsonResponse(categories);
    if (url.includes("needsReview=1"))
      return jsonResponse({ transactions: rows, total: rows.length });
    if (url.startsWith("/api/transactions/manual")) return jsonResponse({ success: true });
    if (init?.method === "PATCH" || init?.method === "PUT") return jsonResponse({ success: true });
    return jsonResponse({ success: true });
  });
}

describe("ReviewInbox", () => {
  it("celebrates an empty inbox instead of rendering a blank card", async () => {
    reviewFetch([]);
    renderWithQuery(<ReviewInbox />);

    expect(await screen.findByText("review.allDone")).toBeInTheDocument();
    expect(screen.getByText("review.allDoneHint")).toBeInTheDocument();
  });

  it("shows the row and approves it from the row action", async () => {
    const user = userEvent.setup();
    const fetch = reviewFetch([makeRow()]);
    renderWithQuery(<ReviewInbox />);

    expect(await screen.findByText("Coffee")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "review.approve" }));

    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/7",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("shows the suggestion source and rejects it from the keyboard", async () => {
    const fetch = reviewFetch([makeRow({ categoryOrigin: "memory", categoryConfidence: 0.9 })]);
    renderWithQuery(<ReviewInbox />);

    expect(await screen.findByText("Coffee")).toBeInTheDocument();
    expect(screen.getByText(/review\.suggestedBy/)).toBeInTheDocument();
    expect(screen.getByText(/review\.confidence/)).toBeInTheDocument();

    const list = screen.getByRole("list", { name: "review.listLabel" });
    fireEvent.keyDown(list, { key: "r" });

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ reject: true }),
        }),
      ),
    );
  });

  it("approves the focused row from the keyboard", async () => {
    const fetch = reviewFetch([makeRow()]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    const list = screen.getByRole("list", { name: "review.listLabel" });
    fireEvent.keyDown(list, { key: "a" });

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
  });

  it("moves with the arrow keys, selects with x, and approves only the selected rows", async () => {
    const fetch = reviewFetch([
      makeRow({ id: 7, description: "Coffee" }),
      makeRow({ id: 8, description: "Taxi" }),
    ]);
    renderWithQuery(<ReviewInbox />);

    const rows = await screen.findAllByRole("listitem");
    fireEvent.keyDown(rows[0]!, { key: "ArrowDown" });
    await waitFor(() => expect(rows[1]).toHaveAttribute("aria-current", "true"));

    fireEvent.keyDown(rows[1]!, { key: "x" });
    await waitFor(() =>
      expect(
        screen.getAllByRole("checkbox").filter((box) => (box as HTMLInputElement).checked),
      ).toHaveLength(1),
    );

    fireEvent.keyDown(rows[1]!, { key: "A", shiftKey: true });
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/8",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    expect(
      fetch.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/transactions/7" &&
          (init as RequestInit | undefined)?.method === "PATCH",
      ),
    ).toBe(false);
  });

  it("asks for a category before approving a row without one and saves the picked category", async () => {
    const user = userEvent.setup();
    const fetch = reviewFetch([makeRow({ categoryId: null, categoryName: null })]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    expect(screen.getByRole("button", { name: "review.approve" })).toBeDisabled();

    const list = screen.getByRole("list", { name: "review.listLabel" });
    fireEvent.keyDown(list, { key: "a" });
    await waitFor(() => expect(screen.getByText("Coffee")).toBeInTheDocument());
    expect(
      fetch.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/transactions/7" &&
          (init as RequestInit | undefined)?.method === "PATCH",
      ),
    ).toBe(false);

    await user.selectOptions(screen.getByLabelText("review.category"), "2");
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    const body = JSON.parse(
      String(
        (
          fetch.mock.calls.find(
            ([, init]) => (init as RequestInit | undefined)?.method === "PUT",
          )?.[1] as RequestInit | undefined
        )?.body,
      ),
    );
    expect(body).toMatchObject({ categoryId: 2 });
  });

  it("saves a memo on blur and marks a row as a transfer", async () => {
    const user = userEvent.setup();
    const fetch = reviewFetch([makeRow()]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    await user.type(screen.getByLabelText("review.memo"), "called the bank");
    await user.tab();

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/manual?id=7",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "review.markTransfer" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
  });

  it("approves every row that has a category from the header action", async () => {
    const user = userEvent.setup();
    const fetch = reviewFetch([
      makeRow({ id: 7, description: "Coffee" }),
      makeRow({ id: 8, description: "Taxi" }),
      makeRow({ id: 9, description: "Unknown", categoryId: null, categoryName: null }),
    ]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    await user.click(screen.getByRole("button", { name: "review.approveAll" }));

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/8",
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(
      fetch.mock.calls.some(
        ([input, init]) =>
          String(input) === "/api/transactions/9" &&
          (init as RequestInit | undefined)?.method === "PATCH",
      ),
    ).toBe(false);
  });

  it("shows a retryable error when the inbox cannot load", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch((input) => {
      const url = String(input);
      if (url.includes("needsReview=1")) return jsonResponse({ error: "down" }, 500);
      return jsonResponse(categories);
    });
    renderWithQuery(<ReviewInbox />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("dataState.error");
    await user.click(screen.getByRole("button", { name: "dataState.retry" }));

    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(([input]) => String(input).includes("needsReview=1")).length,
      ).toBeGreaterThan(1),
    );
  });

  it("shows a loading card while the inbox is in flight", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.includes("needsReview=1")) return new Promise<Response>(() => {});
      return jsonResponse(categories);
    });
    renderWithQuery(<ReviewInbox />);

    expect(await screen.findByRole("status", { name: "dataState.loading" })).toBeInTheDocument();
  });

  it("restores a row and reports when approval fails", async () => {
    const user = userEvent.setup();
    stubFetch((input, init) => {
      const url = String(input);
      if (url.startsWith("/api/categories")) return jsonResponse(categories);
      if (url.includes("needsReview=1"))
        return jsonResponse({ transactions: [makeRow()], total: 1 });
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      if (init?.method === "PATCH" && body?.approve === true)
        return jsonResponse({ error: "nope" }, 500);
      return jsonResponse({ success: true });
    });
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    await user.click(screen.getByRole("button", { name: "review.approve" }));

    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(screen.getByText("Coffee")).toBeInTheDocument();
  });

  it("restores a row and reports when saving a category fails", async () => {
    const user = userEvent.setup();
    stubFetch((input, init) => {
      const url = String(input);
      if (url.startsWith("/api/categories")) return jsonResponse(categories);
      if (url.includes("needsReview=1"))
        return jsonResponse({ transactions: [makeRow({ categoryId: null })], total: 1 });
      if (init?.method === "PUT") return jsonResponse({ error: "nope" }, 500);
      return jsonResponse({ success: true });
    });
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    await user.selectOptions(screen.getByLabelText("review.category"), "2");

    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(screen.getByText("Coffee")).toBeInTheDocument();
  });

  it("restores a row when memo and transfer writes fail", async () => {
    const user = userEvent.setup();
    stubFetch((input, init) => {
      const url = String(input);
      if (url.startsWith("/api/categories")) return jsonResponse(categories);
      if (url.includes("needsReview=1"))
        return jsonResponse({ transactions: [makeRow()], total: 1 });
      if (url.startsWith("/api/transactions/manual")) return jsonResponse({ error: "memo" }, 500);
      if (init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        if (body.kind) return jsonResponse({ error: "kind" }, 500);
      }
      return jsonResponse({ success: true });
    });
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    await user.type(screen.getByLabelText("review.memo"), "note");
    await user.tab();
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "review.markTransfer" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Coffee")).toBeInTheDocument();
  });

  it("undoes a multi-row approval from the toast action", async () => {
    const user = userEvent.setup();
    const fetch = reviewFetch([
      makeRow({ id: 7, description: "Coffee" }),
      makeRow({ id: 8, description: "Taxi" }),
    ]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    await user.click(screen.getByRole("button", { name: "review.approveAll" }));
    await waitFor(() => expect(toastMock).toHaveBeenCalled());

    const action = (toastMock.mock.calls as unknown[][])
      .flatMap((call: unknown[]) => call)
      .map((value: unknown) => value as { action?: { onClick?: () => void } } | undefined)
      .find((value) => typeof value?.action?.onClick === "function")?.action;
    expect(action?.onClick).toBeTypeOf("function");
    await act(async () => {
      action!.onClick!();
    });

    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(
          ([input, init]) =>
            String(input) === "/api/transactions/7" &&
            JSON.parse(String((init as RequestInit | undefined)?.body)).approve === false,
        ).length,
      ).toBe(1),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/transactions/8",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("renders legacy source and confidence fallbacks", async () => {
    reviewFetch([
      makeRow({
        id: 7,
        description: "User row",
        categorySource: "user",
        categoryOrigin: null,
        categoryConfidence: 9,
      }),
      makeRow({
        id: 8,
        description: "Unknown row",
        categorySource: null,
        categoryOrigin: "mystery",
        categoryConfidence: null,
        aiConfidence: null,
        categoryName: null,
      }),
    ]);
    renderWithQuery(<ReviewInbox />);

    expect(await screen.findByText("User row")).toBeInTheDocument();
    expect(screen.getByText(/review\.suggestedBy/)).toBeInTheDocument();
    expect(screen.getByText(/review\.confidence/)).toBeInTheDocument();
    expect(screen.getByText("Unknown row")).toBeInTheDocument();
    expect(screen.queryByText(/review\.sourceAI/)).not.toBeInTheDocument();
  });

  it("reports a failed reject and keeps the row", async () => {
    const user = userEvent.setup();
    stubFetch((input, init) => {
      const url = String(input);
      if (url.startsWith("/api/categories")) return jsonResponse(categories);
      if (url.includes("needsReview=1"))
        return jsonResponse({ transactions: [makeRow()], total: 1 });
      if (init?.method === "PATCH") throw new Error("offline");
      return jsonResponse({ success: true });
    });
    renderWithQuery(<ReviewInbox />);

    expect(await screen.findByText("Coffee")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "review.reject" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(screen.getByText("Coffee")).toBeInTheDocument();
  });

  it("undoes a single approval from the keyboard", async () => {
    const fetch = reviewFetch([
      makeRow({ id: 7, description: "Coffee" }),
      makeRow({ id: 8, description: "Taxi" }),
    ]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    const list = screen.getByRole("list", { name: "review.listLabel" });
    fireEvent.keyDown(list, { key: "Enter" });
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    fireEvent.keyDown(list, { key: "z" });
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/transactions/7",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ approve: false }),
        }),
      ),
    );
  });

  it("focuses, escapes, ignores modifiers, and toggles a row checkbox", async () => {
    const user = userEvent.setup();
    reviewFetch([
      makeRow({ id: 7, description: "Coffee" }),
      makeRow({ id: 8, description: "Taxi" }),
    ]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    const list = screen.getByRole("list", { name: "review.listLabel" });
    const rows = screen.getAllByRole("listitem");

    fireEvent.keyDown(list, { key: "z" });
    fireEvent.keyDown(list, { key: "a", ctrlKey: true });
    expect(screen.getByText("Coffee")).toBeInTheDocument();

    fireEvent.keyDown(list, { key: "c" });
    const picker = document.getElementById("review-cat-7") as HTMLSelectElement;
    expect(picker).toHaveFocus();

    fireEvent.keyDown(picker, { key: "Escape" });
    await waitFor(() => expect(rows[0]).toHaveFocus());

    fireEvent.keyDown(list, { key: "ArrowDown" });
    await waitFor(() => expect(rows[1]).toHaveAttribute("aria-current", "true"));
    fireEvent.keyDown(list, { key: "ArrowUp" });
    await waitFor(() => expect(rows[0]).toHaveAttribute("aria-current", "true"));

    const checkbox = screen.getAllByRole("checkbox")[0]! as HTMLInputElement;
    await user.click(checkbox);
    expect(checkbox.checked).toBe(true);
    await user.click(checkbox);
    expect(checkbox.checked).toBe(false);
  });

  it("uses income categories for income rows", async () => {
    reviewFetch([makeRow({ id: 7, kind: "income", categoryId: 4, categoryName: "Salary" })]);
    renderWithQuery(<ReviewInbox />);

    await screen.findByText("Coffee");
    const picker = screen.getByLabelText("review.category") as HTMLSelectElement;
    expect(Array.from(picker.options).some((option) => option.textContent === "Salary")).toBe(true);
    expect(Array.from(picker.options).some((option) => option.textContent === "Restaurants")).toBe(
      false,
    );
  });

  it("has no serious or critical axe violations", async () => {
    reviewFetch([makeRow()]);
    const { container } = renderWithQuery(<ReviewInbox />);
    await screen.findByText("Coffee");

    await expectNoSeriousA11yViolations(container);
  });
});
