import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { BudgetGoals } from "@/components/dashboard/budget-goals";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

interface GoalLine {
  categoryId: number;
  name: string;
  base: number;
  goalAmount: number | null;
  goalDue: string | null;
}

interface Payload {
  view: { period: { key: string } };
  lines: GoalLine[];
}

const payload: Payload = {
  view: { period: { key: "2026-12" } },
  lines: [
    { categoryId: 1, name: "Food", base: 1200, goalAmount: 900, goalDue: "2026-12-15" },
    { categoryId: 2, name: "Transport", base: 400, goalAmount: null, goalDue: null },
  ],
};

function goalsFetch(
  data: Payload = payload,
  options: { loadError?: boolean; patchError?: boolean } = {},
) {
  return stubFetch((input, init) => {
    const url = String(input);
    if (url.startsWith("/api/budgets/period")) {
      if (init?.method === "PATCH") {
        if (options.patchError) return jsonResponse({ error: "failed" }, 500);
        return jsonResponse({ success: true });
      }
      if (options.loadError) return jsonResponse({ error: "failed" }, 500);
      return jsonResponse(data);
    }
    return jsonResponse({});
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function patchBodies(fetchMock: ReturnType<typeof goalsFetch>) {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

async function openFood(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText("Food");
  await user.click(screen.getAllByRole("button", { name: "budgetGoals.openGoal" })[0]);
  return screen.findByRole("dialog");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BudgetGoals", () => {
  it("renders an empty state by namespace key without NaN or 0%", async () => {
    stubFetch(() => jsonResponse({ view: { period: { key: "2026-12" } }, lines: [] }));
    const { container } = renderWithQuery(<BudgetGoals />);

    expect(await screen.findByText("budgetGoals.empty")).toBeInTheDocument();
    expect(screen.getByText("budgetGoals.title")).toBeInTheDocument();
    expect(screen.getByText("budgetGoals.description")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bNaN\b|0%/);
  });

  it("shows a status while the period is loading, then the goal rows", async () => {
    const gate = deferred<Response>();
    stubFetch((input) => {
      if (String(input).startsWith("/api/budgets/period")) return gate.promise;
      return jsonResponse({});
    });
    renderWithQuery(<BudgetGoals />);

    expect(screen.getByRole("status", { name: "budgetGoals.loading" })).toBeInTheDocument();
    gate.resolve(jsonResponse(payload));

    expect(await screen.findByText("Food")).toBeInTheDocument();
    expect(screen.getByText("Transport")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows an alert instead of an empty state when the period request fails", async () => {
    goalsFetch(payload, { loadError: true });
    renderWithQuery(<BudgetGoals />);

    expect(await screen.findByRole("alert")).toHaveTextContent("budgetGoals.loadFailed");
  });

  it("retries the period request after a failure", async () => {
    const user = userEvent.setup();
    let fail = true;
    stubFetch((input) => {
      if (String(input).startsWith("/api/budgets/period"))
        return fail ? jsonResponse({ error: "failed" }, 500) : jsonResponse(payload);
      return jsonResponse({});
    });
    renderWithQuery(<BudgetGoals />);

    expect(await screen.findByRole("alert")).toHaveTextContent("budgetGoals.loadFailed");
    fail = false;
    await user.click(screen.getByRole("button", { name: "budgetGoals.retry" }));
    expect(await screen.findByText("Food")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("saves a goal amount and due date for the loaded period", async () => {
    const fetchMock = goalsFetch(payload);
    const saved = vi.spyOn(toast, "success").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<BudgetGoals />);

    const row = await openFood(user);
    const goal = within(row).getByLabelText("budgetGoals.goal");
    const due = within(row).getByLabelText("budgetGoals.due");
    expect(goal).toHaveValue("900");
    expect(due).toHaveValue("2026-12-15");

    await user.clear(goal);
    await user.type(goal, "250");
    await user.clear(due);
    await user.type(due, "2026-12-31");
    await user.click(within(row).getByRole("button", { name: "budgetGoals.save" }));

    await waitFor(() => expect(patchBodies(fetchMock)).toHaveLength(1));
    expect(patchBodies(fetchMock)[0]).toEqual({
      categoryId: 1,
      period: "2026-12",
      goalAmount: 250,
      goalDue: "2026-12-31",
    });
    await waitFor(() => expect(saved).toHaveBeenCalledWith("budgetGoals.saved"));
  });

  it("sends null when a goal is cleared", async () => {
    const fetchMock = goalsFetch(payload);
    vi.spyOn(toast, "success").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<BudgetGoals />);

    const row = await openFood(user);
    const goal = within(row).getByLabelText("budgetGoals.goal");
    await user.clear(goal);
    await user.click(within(row).getByRole("button", { name: "budgetGoals.save" }));

    await waitFor(() => expect(patchBodies(fetchMock)).toHaveLength(1));
    expect(patchBodies(fetchMock)[0]).toMatchObject({
      categoryId: 1,
      goalAmount: null,
      goalDue: "2026-12-15",
    });
  });

  it("re-enables save and explains a failed goal update", async () => {
    goalsFetch(payload, { patchError: true });
    const failed = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<BudgetGoals />);

    const row = await openFood(user);
    const save = within(row).getByRole("button", { name: "budgetGoals.save" });
    await user.click(save);

    await waitFor(() => expect(failed).toHaveBeenCalledWith("budgetGoals.saveFailed"));
    await waitFor(() => expect(save).toBeEnabled());
  });

  it("edits a goal in the keyboard dialog and saves from it", async () => {
    const fetchMock = goalsFetch(payload);
    vi.spyOn(toast, "success").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<BudgetGoals />);

    await screen.findByText("Food");
    await user.click(screen.getAllByRole("button", { name: "budgetGoals.openGoal" })[0]);

    const dialog = screen.getByRole("dialog");
    const goal = within(dialog).getByLabelText("budgetGoals.goal");
    const due = within(dialog).getByLabelText("budgetGoals.due");
    expect(goal).toHaveValue("900");
    await user.clear(goal);
    await user.type(goal, "750");
    await user.clear(due);
    await user.type(due, "2026-12-20");
    await user.click(within(dialog).getByRole("button", { name: "budgetGoals.save" }));

    await waitFor(() => expect(patchBodies(fetchMock)).toHaveLength(1));
    expect(patchBodies(fetchMock)[0]).toMatchObject({
      categoryId: 1,
      goalAmount: 750,
      goalDue: "2026-12-20",
    });
  });

  it("has no serious or critical axe violations in the empty state", async () => {
    stubFetch(() => jsonResponse({ view: { period: { key: "2026-12" } }, lines: [] }));
    const { container } = renderWithQuery(<BudgetGoals />);
    await screen.findByText("budgetGoals.empty");

    await expectNoSeriousA11yViolations(container);
  });

  it("has no serious or critical axe violations with goal rows", async () => {
    goalsFetch(payload);
    const { container } = renderWithQuery(<BudgetGoals />);
    await screen.findByText("Food");

    await expectNoSeriousA11yViolations(container);
  });
});
