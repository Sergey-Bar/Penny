import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReconcilePayload, ReconcileRow } from "@/lib/api";
import { CleanupSheet } from "@/components/transactions/cleanup-sheet";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

function row(id: number, overrides: Partial<ReconcileRow> = {}): ReconcileRow {
  return {
    id,
    account: "1001",
    currency: "ILS",
    amount: -42,
    date: "2026-01-05",
    status: "completed",
    provider: "leumi",
    syncRunId: 1,
    description: `Row ${id}`,
    ...overrides,
  };
}

interface CleanupOptions {
  reconcile?: ReconcilePayload;
  patterns?: string[];
}

function cleanupFetch(options: CleanupOptions = {}) {
  const reconcile: ReconcilePayload = options.reconcile ?? { pairs: [], stale: [], days: 14 };
  const patterns = options.patterns ?? [];
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/transactions/reconcile?")) return jsonResponse(reconcile);
    if (url === "/api/transactions/reconcile" && method === "POST")
      return jsonResponse({ undoToken: "undo-1" });
    if (url === "/api/transactions/generic" && method === "POST")
      return jsonResponse({ pattern: "Tea" });
    if (url === "/api/transactions/generic") return jsonResponse({ patterns });
    if (url === "/api/recurring/manual" && method === "POST") return jsonResponse({ id: 3 });
    if (url === "/api/recurring/manual") return jsonResponse({ items: [] });
    if (url.startsWith("/api/recurring/manual/") && method === "PATCH")
      return jsonResponse({ success: true });
    if (url.startsWith("/api/recurring/manual/") && method === "DELETE")
      return jsonResponse({ success: true });
    return jsonResponse({});
  });
}

function bodies(fetchMock: ReturnType<typeof cleanupFetch>, url: string, method: string) {
  return fetchMock.mock.calls
    .filter(
      ([input, init]) =>
        String(input) === url && (init as RequestInit | undefined)?.method === method,
    )
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CleanupSheet reconciliation", () => {
  it("shows a loading line before the duplicate scan answers, then its empty state", async () => {
    const gate = deferred<Response>();
    stubFetch((input) => {
      if (String(input).startsWith("/api/transactions/reconcile?")) return gate.promise;
      return jsonResponse({});
    });
    renderWithQuery(<CleanupSheet open onOpenChange={vi.fn()} />);

    expect(await screen.findByRole("status", { name: "reconcile.loading" })).toBeInTheDocument();
    gate.resolve(jsonResponse({ pairs: [], stale: [], days: 14 }));
    expect(await screen.findByText("reconcile.noPairs")).toBeInTheDocument();
  });

  it("merges, dismisses and removes duplicate pairs through the reconcile route", async () => {
    const pair = { a: row(1), b: row(2, { provider: "file", status: "pending" }), keepId: 1 };
    const fetchMock = cleanupFetch({
      reconcile: { pairs: [pair], stale: [], days: 14 },
    });
    const user = userEvent.setup();
    renderWithQuery(<CleanupSheet open onOpenChange={vi.fn()} />);

    expect(await screen.findByText("Row 1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "reconcile.merge" }));
    await waitFor(() =>
      expect(bodies(fetchMock, "/api/transactions/reconcile", "POST")).toContainEqual({
        action: "merge",
        keepId: 1,
        dropId: 2,
      }),
    );

    await user.click(screen.getByRole("button", { name: "reconcile.notDuplicate" }));
    await waitFor(() =>
      expect(bodies(fetchMock, "/api/transactions/reconcile", "POST")).toContainEqual({
        action: "dismiss",
        ids: [1, 2],
      }),
    );

    await user.click(screen.getByRole("button", { name: "reconcile.removeOther" }));
    await waitFor(() =>
      expect(bodies(fetchMock, "/api/transactions/reconcile", "POST")).toContainEqual({
        action: "remove",
        ids: [2],
      }),
    );
  });

  it("clears stale pending rows only after the confirmation", async () => {
    const fetchMock = cleanupFetch({
      reconcile: {
        pairs: [],
        stale: [
          {
            id: 1,
            description: "Pending coffee",
            amount: -12,
            date: "2026-01-05",
            account: "1001",
          },
        ],
        days: 14,
      },
    });
    const user = userEvent.setup();
    renderWithQuery(<CleanupSheet open onOpenChange={vi.fn()} />);

    await user.click(screen.getByRole("radio", { name: "reconcile.tab.pending" }));
    expect(await screen.findByText("Pending coffee")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "reconcile.clearStale" }));

    const dialog = await screen.findByTestId("confirm-dialog");
    expect(dialog).toHaveTextContent("reconcile.confirmClear");
    await user.click(within(dialog).getByRole("button", { name: "common.delete" }));
    await waitFor(() =>
      expect(bodies(fetchMock, "/api/transactions/reconcile", "POST")).toContainEqual({
        action: "remove",
        ids: [1],
      }),
    );
  });

  it("adds and removes generic description patterns", async () => {
    const fetchMock = cleanupFetch({ patterns: ["Coffee"] });
    const user = userEvent.setup();
    renderWithQuery(<CleanupSheet open onOpenChange={vi.fn()} />);

    await user.click(screen.getByRole("radio", { name: "reconcile.tab.generic" }));
    const field = await screen.findByLabelText("reconcile.genericPattern");
    await user.type(field, "Tea");
    await user.click(screen.getByRole("button", { name: "reconcile.add" }));

    await waitFor(() =>
      expect(bodies(fetchMock, "/api/transactions/generic", "POST")).toContainEqual({
        pattern: "Tea",
        remove: false,
      }),
    );

    await user.click(screen.getByRole("button", { name: "reconcile.remove" }));
    await waitFor(() =>
      expect(bodies(fetchMock, "/api/transactions/generic", "POST")).toContainEqual({
        pattern: "Coffee",
        remove: true,
      }),
    );
  });

  it("creates a manual recurring series from the recurring tab", async () => {
    const fetchMock = cleanupFetch();
    const user = userEvent.setup();
    renderWithQuery(<CleanupSheet open onOpenChange={vi.fn()} />);

    await user.click(screen.getByRole("radio", { name: "reconcile.tab.recurring" }));
    const name = await screen.findByLabelText("reconcile.seriesName");
    await user.type(name, "Rent");
    await user.click(screen.getByRole("radio", { name: "reconcile.cadences.weekly" }));
    await user.type(screen.getByLabelText("reconcile.amount"), "100");
    await user.type(screen.getByLabelText("reconcile.day"), "1");
    expect(name).toHaveValue("Rent");
    const create = screen.getByRole("button", { name: "reconcile.create" });
    expect(create).toBeEnabled();
    fireEvent.submit(create.closest("form") as HTMLFormElement);

    await waitFor(() => expect(bodies(fetchMock, "/api/recurring/manual", "POST")).toHaveLength(1));
    expect(bodies(fetchMock, "/api/recurring/manual", "POST")[0]).toMatchObject({
      name: "Rent",
      cadence: "weekly",
      amount: 100,
      dayOfMonth: 1,
    });
  });

  it("has no serious or critical axe violations", async () => {
    cleanupFetch();
    renderWithQuery(<CleanupSheet open onOpenChange={vi.fn()} />);
    await screen.findByText("reconcile.noPairs");

    await expectNoSeriousA11yViolations(document.body);
  });
});
