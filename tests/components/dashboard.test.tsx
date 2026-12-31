import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dashboard } from "@/components/dashboard/dashboard";
import type { HouseholdMember } from "@/lib/household";
import { makeCategory } from "../factories/category";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

vi.mock("@/components/layout/app-shell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

const studioState = vi.hoisted(() => ({
  save: vi.fn(),
  prefs: {
    accent: "teal",
    density: "comfortable",
    layout: "cards",
    motion: true,
    chart: "donut",
    showChart: true,
    showJourney: true,
  },
}));

vi.mock("@/components/studio-provider", () => ({
  useStudio: () => ({
    preferences: studioState.prefs,
    save: studioState.save,
    resolvedStudioTheme: "pearl",
  }),
}));

vi.mock("@/components/dashboard/studio-copy", () => ({
  useStudioCopy: () => new Proxy({}, { get: (_target, key) => `studioCopy.${String(key)}` }),
}));

const settings = {
  aiProvider: "openai",
  household: {
    members: [] as HouseholdMember[],
    incomeShape: null,
    moneyStyle: null,
    gentleMode: false,
    gentleSuggestionDismissed: false,
    welcomeDismissed: true,
    events: [],
  },
};

const summary = {
  periodTotal: 500,
  transactionCount: 8,
  monthlySpend: [{ month: "2026-12", amount: 500 }],
  topMerchants: [],
  categoryBreakdown: [{ categoryId: 1, name: "Food", color: "#81B482", amount: 500, count: 8 }],
  categoriesWithData: [
    makeCategory({ categoryId: 1, categoryName: "Food", isParent: true, budget: 900, spent: 300 }),
    makeCategory({
      categoryId: 2,
      categoryName: "Groceries",
      parentId: 1,
      budget: 500,
      spent: 200,
    }),
  ],
  uncategorized: { spent: 0, count: 0 },
  totalBudget: 900,
  budgetedSpent: 500,
  income: 0,
  overallPercentSpent: 55,
  timeElapsedPercent: 50,
  daysUntilPayday: 10,
  paydayDay: 10,
  todayLabel: "Dec 4",
  monthLabel: "December",
  pacePhrase: "on pace",
  typicalMonthly: 700,
};

const recent = {
  id: 1,
  accountNumber: "1001",
  date: "2026-12-02",
  processedDate: "2026-12-02",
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
  createdAt: "2026-12-02T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  categoryName: "Food",
  categoryColor: "#81B482",
  isExcluded: false,
};

const integration = {
  id: 1,
  provider: "leumi",
  label: "Checking",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  lastSyncAt: "2026-12-04T00:00:00.000Z",
  transactionCount: 10,
  requiresManualTwoFactor: false,
  hasTwoFactorToken: false,
};

function dashboardFetch(
  options: {
    periodTotal?: number;
    banks?: unknown[];
    summaryBody?: typeof summary | null;
    settingsBody?: typeof settings;
  } = {},
) {
  return stubFetch((input) => {
    const url = String(input);
    if (url.startsWith("/api/settings")) return jsonResponse(options.settingsBody ?? settings);
    if (url.startsWith("/api/summary")) {
      return jsonResponse(options.summaryBody !== undefined ? options.summaryBody : summary);
    }
    if (url.startsWith("/api/transactions"))
      return jsonResponse({
        transactions: [recent],
        total: options.periodTotal ?? 1,
      });
    if (url.startsWith("/api/integrations")) return jsonResponse(options.banks ?? [integration]);
    if (url.startsWith("/api/budgets/moves")) return jsonResponse([]);
    if (url.startsWith("/api/budgets/suggest")) return jsonResponse([]);
    if (url.startsWith("/api/budgets/smoothing")) return jsonResponse({ smoothing: null });
    if (url.startsWith("/api/overview"))
      return jsonResponse({ monthly: [], period: { months: [] } });
    if (url.startsWith("/api/periodic")) return jsonResponse({ items: [], suggestions: [] });
    if (url.startsWith("/api/plan")) return jsonResponse({ goals: [] });
    return jsonResponse({});
  });
}

afterEach(() => {
  window.localStorage.clear();
  studioState.save.mockClear();
  studioState.prefs.chart = "donut";
  studioState.prefs.showChart = true;
  studioState.prefs.showJourney = true;
  vi.restoreAllMocks();
});

describe("Dashboard", () => {
  it("shows one retryable error card when the dashboard data cannot load", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch(() => jsonResponse({ error: "down" }, 500));
    renderWithQuery(<Dashboard />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("dataState.error");
    const retry = screen.getByRole("button", { name: "dataState.retry" });
    await user.click(retry);
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(([input]) => String(input).startsWith("/api/summary")).length,
      ).toBeGreaterThan(1),
    );
  });

  it("starts an empty install from the connect prompt, not an empty chart", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.startsWith("/api/settings")) return jsonResponse(settings);
      if (url.startsWith("/api/summary")) {
        return jsonResponse({ categoriesWithData: [], periodTotal: 0 });
      }
      if (url.startsWith("/api/transactions")) return jsonResponse({ transactions: [], total: 0 });
      if (url.startsWith("/api/integrations")) return jsonResponse([]);
      if (url.startsWith("/api/budgets/moves")) return jsonResponse([]);
      return jsonResponse({});
    });

    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("dataState.title")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /dataState.connect/ })).toHaveAttribute(
      "href",
      "/settings/connections",
    );
  });

  it("shows a loading card while the summary is still in flight", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.startsWith("/api/summary")) return new Promise<Response>(() => {});
      if (url.startsWith("/api/settings")) return jsonResponse(settings);
      if (url.startsWith("/api/transactions")) return jsonResponse({ transactions: [], total: 0 });
      if (url.startsWith("/api/integrations")) return jsonResponse([]);
      if (url.startsWith("/api/budgets/moves")) return jsonResponse([]);
      if (url.startsWith("/api/overview"))
        return jsonResponse({ monthly: [], period: { months: [] } });
      return jsonResponse({});
    });

    renderWithQuery(<Dashboard />);

    expect(await screen.findByRole("status", { name: "dataState.loading" })).toBeInTheDocument();
  });

  it("renders the funded month, switches category views, and lists recent transactions", async () => {
    const user = userEvent.setup();
    dashboardFetch();
    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("dashboard.stripLeft")).toBeInTheDocument();
    expect(screen.getByText("dashboard.stripBudget")).toBeInTheDocument();
    expect(screen.getByText("dashboard.stripSpent")).toBeInTheDocument();
    expect(screen.getByText("Coffee")).toBeInTheDocument();
    expect(screen.getByText("studioCopy.distribution")).toBeInTheDocument();
    expect(screen.getByText("studioCopy.journey")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "budgetTable.caption" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "dashboard.viewModeGrouped" }));
    expect(await screen.findByText("dashboard.budgetsHeading")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "dashboard.viewModeAll" }));
    expect(screen.getByText("dashboard.budgetsHeading")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "dashboard.viewModeTable" }));
    expect(screen.getByRole("group", { name: "budgetTable.caption" })).toBeInTheDocument();
  });

  it("shows the connected period empty state when there are no movements yet", async () => {
    dashboardFetch({ periodTotal: 0 });
    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("dataState.periodTitle")).toBeInTheDocument();
    expect(screen.getByText("dataState.periodHint")).toBeInTheDocument();
  });

  it("moves to the previous month and reloads the summary for it", async () => {
    const user = userEvent.setup();
    const fetch = dashboardFetch();
    renderWithQuery(<Dashboard />);

    await screen.findByText("dashboard.stripLeft");
    await user.click(screen.getByRole("button", { name: "nav.prevMonth" }));

    const israelToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(
      new Date(),
    );
    const [year, month] = israelToday.split("-").map(Number);
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const from = `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(([input]) => String(input).includes(`/api/summary?from=${from}`)),
      ).toBe(true),
    );
  });

  it("filters the month by household member", async () => {
    const user = userEvent.setup();
    const fetch = dashboardFetch({
      settingsBody: {
        ...settings,
        household: {
          ...settings.household,
          members: [
            { id: "m1", name: "Dana", role: "me", birthYear: null },
            { id: "m2", name: "Omer", role: "partner", birthYear: null },
          ],
        },
      },
    });

    renderWithQuery(<Dashboard />);
    await screen.findByText("dashboard.stripLeft");

    const select = screen.getByRole("combobox", { name: "ownerFilter.filter" });
    await user.selectOptions(select, "m1");

    await waitFor(() =>
      expect(fetch.mock.calls.some(([input]) => String(input).includes("owner=m1"))).toBe(true),
    );
  });

  it("shows overspending and a zero-budget category in the hero", async () => {
    const overBudget = {
      ...summary,
      totalBudget: 500,
      budgetedSpent: 900,
      overallPercentSpent: 180,
      categoriesWithData: [
        makeCategory({ categoryId: 1, categoryName: "Food", budget: 500, spent: 800 }),
        makeCategory({ categoryId: 2, categoryName: "Zero", budget: 0, spent: 100 }),
      ],
      uncategorized: { spent: 0, count: 0 },
    };
    dashboardFetch({ summaryBody: overBudget });
    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("dashboard.stripLeft")).toBeInTheDocument();
    expect(screen.getByText("dashboard.stripOver")).toBeInTheDocument();
  });

  it("renders without a usage ring when no budget is configured", async () => {
    const noBudget = {
      ...summary,
      totalBudget: 0,
      budgetedSpent: 0,
      overallPercentSpent: 0,
      categoriesWithData: [
        makeCategory({ categoryId: 1, categoryName: "Food", budget: 0, spent: 100 }),
      ],
      uncategorized: { spent: 0, count: 0 },
    };
    dashboardFetch({ summaryBody: noBudget, periodTotal: 5 });
    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("dashboard.stripLeft")).toBeInTheDocument();
    expect(screen.getByText("dashboard.stripBudget")).toBeInTheDocument();
  });

  it("reports a recent-transactions error without hiding the month", async () => {
    const user = userEvent.setup();
    const fetch = stubFetch((input) => {
      const url = String(input);
      if (url.startsWith("/api/settings")) return jsonResponse(settings);
      if (url.startsWith("/api/summary")) return jsonResponse(summary);
      if (url.startsWith("/api/transactions")) {
        if (url.includes("limit=5")) return jsonResponse({ error: "recent down" }, 500);
        return jsonResponse({ transactions: [], total: 1 });
      }
      if (url.startsWith("/api/integrations")) return jsonResponse([integration]);
      if (url.startsWith("/api/budgets/moves")) return jsonResponse([]);
      if (url.startsWith("/api/budgets/suggest")) return jsonResponse([]);
      if (url.startsWith("/api/budgets/smoothing")) return jsonResponse({ smoothing: null });
      if (url.startsWith("/api/overview"))
        return jsonResponse({ monthly: [], period: { months: [] } });
      if (url.startsWith("/api/periodic")) return jsonResponse({ items: [], suggestions: [] });
      if (url.startsWith("/api/plan")) return jsonResponse({ goals: [] });
      return jsonResponse({});
    });
    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("dashboard.stripLeft")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("dataState.error");
    await user.click(screen.getByRole("button", { name: "dataState.retry" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(
          ([input]) =>
            String(input).startsWith("/api/transactions") && String(input).includes("limit=5"),
        ).length,
      ).toBeGreaterThan(1),
    );
  });

  it("saves the chosen chart style", async () => {
    const user = userEvent.setup();
    dashboardFetch();
    renderWithQuery(<Dashboard />);

    await screen.findByText("studioCopy.distribution");
    await user.click(screen.getByRole("button", { name: "studioCopy.bars" }));

    expect(studioState.save).toHaveBeenCalledWith(expect.objectContaining({ chart: "bars" }));
  });

  it("opens on the same list on a narrow screen", async () => {
    const originalMatchMedia = window.matchMedia;
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(() => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
    try {
      dashboardFetch();
      renderWithQuery(<Dashboard />);

      expect(await screen.findByRole("group", { name: "budgetTable.caption" })).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: originalMatchMedia,
      });
      Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    }
  });

  it("falls back to the list when the stored view mode cannot be read", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    dashboardFetch();
    renderWithQuery(<Dashboard />);

    expect(await screen.findByRole("group", { name: "budgetTable.caption" })).toBeInTheDocument();
  });

  it("renders an empty budget when the summary is missing", async () => {
    const user = userEvent.setup();
    dashboardFetch({ summaryBody: null });
    renderWithQuery(<Dashboard />);

    expect(await screen.findByText("budgetTable.empty")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "dashboard.viewModeGrouped" }));
    expect(await screen.findByText("dashboard.budgetsHeading")).toBeInTheDocument();
  });

  it("has no serious or critical axe violations", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.startsWith("/api/settings")) return jsonResponse(settings);
      if (url.startsWith("/api/summary")) {
        return jsonResponse({ categoriesWithData: [], totalBudget: 0, periodTotal: 0 });
      }
      if (url.startsWith("/api/transactions")) return jsonResponse({ transactions: [], total: 0 });
      if (url.startsWith("/api/integrations")) return jsonResponse([]);
      if (url.startsWith("/api/budgets/moves")) return jsonResponse([]);
      return jsonResponse({});
    });

    const { container } = renderWithQuery(<Dashboard />);
    await screen.findByText("dataState.title");

    await expectNoSeriousA11yViolations(container);
  });
});
