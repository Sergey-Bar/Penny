import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { A11yProvider } from "@/components/a11y/a11y-menu";
import { AIStep } from "@/components/setup/ai-step";
import { BudgetsStep } from "@/components/setup/budgets-step";
import { CompleteStep } from "@/components/setup/complete-step";
import { ConnectStep, IntroStep } from "@/components/setup/onboarding-steps";
import { MonthlyTargetStep } from "@/components/setup/monthly-target-step";
import { TwoFactorSection } from "@/components/setup/two-factor-section";
import { WorkspaceNameStep } from "@/components/setup/workspace-name-step";
import { BANK_PROVIDERS, type Category, type Integration } from "@/lib/types";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

vi.mock("next-intl", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const format = (template: string, values?: Record<string, unknown>) =>
    template.replace(/\{(\w+)[^}]*\}/g, (_match, key: string) =>
      values?.[key] === undefined ? `{${key}}` : String(values[key]),
    );
  const useTranslations = (namespace?: string) => {
    const t = (key: string, values?: Record<string, unknown>) =>
      namespace === "categoriesSeeded"
        ? key
        : format(namespace ? `${namespace}.${key}` : key, values);
    return Object.assign(t, {
      rich: (key: string, values?: Record<string, unknown>) =>
        format(namespace ? `${namespace}.${key}` : key, values),
      has: () => false,
      markup: (key: string, values?: Record<string, unknown>) =>
        format(namespace ? `${namespace}.${key}` : key, values),
    });
  };
  return { ...actual, useTranslations };
});

vi.mock("framer-motion", async () => {
  const React = await import("react");
  const cache = new Map<string, ({ children }: { children?: ReactNode }) => ReactNode>();
  const make = (tag: string) => {
    const cached = cache.get(tag);
    if (cached) return cached;
    const Stub = ({ children }: { children?: ReactNode }) =>
      React.createElement(tag, null, children);
    cache.set(tag, Stub);
    return Stub;
  };
  return {
    motion: new Proxy({}, { get: (_target, tag) => make(String(tag)) }),
    AnimatePresence: ({ children }: { children?: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    MotionConfig: ({ children }: { children?: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

const categories: Category[] = [
  {
    id: 1,
    parentId: null,
    name: "Living",
    key: "living",
    color: "#81B482",
    icon: "home",
    kind: "expense",
    budgetMode: "budgeted",
    description: null,
    needType: "need",
    costType: "fixed",
  },
  {
    id: 2,
    parentId: 1,
    name: "Groceries",
    key: "groceries",
    color: "#81B482",
    icon: "shopping-basket",
    kind: "expense",
    budgetMode: "budgeted",
    description: null,
    needType: "need",
    costType: "variable",
  },
  {
    id: 3,
    parentId: null,
    name: "Transport",
    key: "transport",
    color: "#4C8BF5",
    icon: "tram-front",
    kind: "expense",
    budgetMode: "tracking",
    description: null,
    needType: "need",
    costType: "variable",
  },
];

const integration: Integration = {
  id: 11,
  provider: "leumi",
  label: "Checking",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  lastSyncAt: null,
  transactionCount: 0,
  requiresManualTwoFactor: false,
  hasTwoFactorToken: false,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setupFetch(
  options: {
    categoriesGate?: Promise<Response>;
    aiModels?: string[];
    integrations?: Integration[];
    settings?: Record<string, unknown>;
  } = {},
) {
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/categories")) {
      if (method === "PUT") return jsonResponse({ success: true });
      return options.categoriesGate ?? jsonResponse(categories);
    }
    if (url === "/api/settings" && method === "PUT") return jsonResponse({});
    if (url === "/api/setup/ai" && method === "POST") return jsonResponse({ success: true });
    if (url.startsWith("/api/ai/ollama/models"))
      return jsonResponse({ models: options.aiModels ?? ["llama3.2:3b"] });
    if (url === "/api/integrations") return jsonResponse(options.integrations ?? [integration]);
    if (url === "/api/settings")
      return jsonResponse(options.settings ?? { aiProvider: "claude", ollamaModel: "" });
    if (url === "/api/budgets") return jsonResponse({ success: true });
    return jsonResponse({});
  });
}

function requestBody(fetchMock: ReturnType<typeof setupFetch>, url: string, method: string) {
  const call = fetchMock.mock.calls.find(
    ([input, init]) =>
      String(input) === url && (init as RequestInit | undefined)?.method === method,
  );
  return JSON.parse(String((call?.[1] as RequestInit | undefined)?.body));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("setup wizard steps", () => {
  it("requires a workspace name, trims it and submits with Enter", async () => {
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<WorkspaceNameStep onComplete={onComplete} />);

    const input = screen.getByLabelText("setup.workspaceLabel");
    expect(screen.getByRole("button", { name: "setup.workspaceCreateButton" })).toBeDisabled();

    await user.type(input, "  Family  ");
    expect(screen.getByRole("button", { name: "setup.workspaceCreateButton" })).toBeEnabled();
    await user.type(input, "{enter}");

    expect(onComplete).toHaveBeenCalledWith("Family");
  });

  it("fills the workspace name from a suggestion and disables the form while creating", async () => {
    const onComplete = vi.fn();
    const user = userEvent.setup();
    const { rerender } = renderWithQuery(<WorkspaceNameStep onComplete={onComplete} />);

    await user.click(screen.getByRole("button", { name: "setup.workspaceSuggestionBusiness" }));
    expect(screen.getByLabelText("setup.workspaceLabel")).toHaveValue(
      "setup.workspaceSuggestionBusiness",
    );

    rerender(<WorkspaceNameStep onComplete={onComplete} submitting />);
    expect(screen.getByLabelText("setup.workspaceLabel")).toBeDisabled();
    expect(screen.getByRole("button", { name: "setup.workspaceCreating" })).toBeDisabled();
  });

  it("rejects a negative monthly target and saves a valid one", async () => {
    const fetchMock = setupFetch();
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<MonthlyTargetStep onComplete={onComplete} />);

    const input = screen.getByLabelText("setup.targetLabel");
    await user.type(input, "-5");
    const next = screen.getByRole("button", { name: "setup.aiContinueButton" });
    expect(next).toBeDisabled();

    await user.clear(input);
    await user.type(input, "500");
    expect(next).toBeEnabled();
    await user.click(next);

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(requestBody(fetchMock, "/api/settings", "PUT")).toMatchObject({ monthlyTarget: 500 });
  });

  it("skips the monthly target by storing null", async () => {
    const fetchMock = setupFetch();
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<MonthlyTargetStep onComplete={onComplete} />);

    await user.click(screen.getByRole("button", { name: "setup.targetSkip" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(requestBody(fetchMock, "/api/settings", "PUT")).toMatchObject({ monthlyTarget: null });
  });

  it("shows budget skeletons while loading, then writes the filled budgets", async () => {
    const gate = deferred<Response>();
    const fetchMock = setupFetch({ categoriesGate: gate.promise });
    const onComplete = vi.fn();
    const user = userEvent.setup();
    const { container } = renderWithQuery(<BudgetsStep onComplete={onComplete} />);

    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(18);
    gate.resolve(jsonResponse(categories));

    expect(await screen.findByText("Living")).toBeInTheDocument();
    expect(screen.getByText("Transport")).toBeInTheDocument();
    const amounts = screen.getAllByRole("spinbutton");
    await user.type(amounts[0], "100");
    await user.click(screen.getByRole("button", { name: "setup.aiContinueButton" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(requestBody(fetchMock, "/api/categories/budget-modes", "PUT")).toMatchObject({
      budgetedIds: [2],
    });
    expect(requestBody(fetchMock, "/api/budgets", "PUT")).toMatchObject({
      categoryId: 2,
      amount: 100,
    });
  });

  it("can skip budgets without writing any", async () => {
    const fetchMock = setupFetch();
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<BudgetsStep onComplete={onComplete} />);

    await screen.findByText("Living");
    await user.click(screen.getByRole("button", { name: "setup.budgetsSkip" }));

    expect(onComplete).toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PUT"),
    ).toBe(false);
  });

  it("requires a Claude key in the expected format before continuing", async () => {
    const fetchMock = setupFetch();
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<AIStep onComplete={onComplete} onBack={vi.fn()} />);

    const key = screen.getByLabelText("setup.aiClaudeKeyLabel");
    const next = screen.getByRole("button", { name: "setup.aiContinueButton" });
    expect(next).toBeDisabled();

    await user.type(key, "not-a-key");
    expect(next).toBeDisabled();
    await user.clear(key);
    await user.type(key, "sk-ant-abcdefghijklmnopqrstuvwxyz");
    expect(next).toBeEnabled();
    await user.click(next);

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(requestBody(fetchMock, "/api/setup/ai", "POST")).toMatchObject({
      provider: "claude",
      apiKey: "sk-ant-abcdefghijklmnopqrstuvwxyz",
    });
  });

  it("continues without a key when the manual provider is chosen", async () => {
    const fetchMock = setupFetch();
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<AIStep onComplete={onComplete} onBack={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /setup\.aiProviderManualTitle/ }));
    const next = screen.getByRole("button", { name: "setup.aiContinueButton" });
    expect(next).toBeEnabled();
    await user.click(next);

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(requestBody(fetchMock, "/api/setup/ai", "POST")).toMatchObject({ provider: "none" });
  });

  it("saves an installed Ollama model with its server URL", async () => {
    const fetchMock = setupFetch({ aiModels: ["llama3.2:3b"] });
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<AIStep onComplete={onComplete} onBack={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /setup\.aiProviderOllamaTitle/ }));
    expect(await screen.findByText("setup.aiOllamaInstalledReady")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "setup.aiContinueButton" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(requestBody(fetchMock, "/api/setup/ai", "POST")).toMatchObject({
      provider: "ollama",
      ollamaUrl: "http://localhost:11434",
      ollamaModel: "llama3.2:3b",
    });
  });

  it("summarizes what is really configured, then finishes", async () => {
    setupFetch();
    const onFinish = vi.fn();
    renderWithQuery(<CompleteStep onFinish={onFinish} />);

    expect(await screen.findByText("setup.completeTitle")).toBeInTheDocument();
    expect(screen.getByText("setup.completeConnections")).toBeInTheDocument();
    expect(await screen.findByText("setup.completeHousehold")).toBeInTheDocument();
    expect(screen.getByText("setup.completeRecommended")).toBeInTheDocument();
    expect(screen.getByText("setup.completeProtection")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "setup.completeFinish" }));

    await waitFor(() => expect(onFinish).toHaveBeenCalled());
  });

  it("keeps the summary honest when no AI or household is configured", async () => {
    setupFetch({
      integrations: [],
      settings: { aiProvider: "ollama", ollamaModel: "llama3.2:3b" },
    });
    renderWithQuery(<CompleteStep onFinish={vi.fn()} />);

    expect(await screen.findByText("setup.completeNotSet")).toBeInTheDocument();
    expect(screen.getByText("setup.completeNoSources")).toBeInTheDocument();
    expect(screen.queryByText(/aiSummary/)).not.toBeInTheDocument();
  });

  it("toggles manual 2FA and disables it for a programmatic bank", async () => {
    const info = BANK_PROVIDERS.find((provider) => provider.id === "leumi") ?? BANK_PROVIDERS[0];
    const onChangeManualFlag = vi.fn();
    const user = userEvent.setup();
    const { rerender } = renderWithQuery(
      <TwoFactorSection
        info={info}
        requiresManualTwoFactor={false}
        onChangeManualFlag={onChangeManualFlag}
      />,
    );

    await user.click(screen.getByRole("switch", { name: "setup.twoFaAccountRequires" }));
    expect(onChangeManualFlag.mock.calls[0][0]).toBe(true);

    rerender(
      <TwoFactorSection
        info={{ ...info, supportsProgrammaticTwoFactor: true }}
        requiresManualTwoFactor={false}
        onChangeManualFlag={onChangeManualFlag}
      />,
    );
    expect(screen.getByRole("switch", { name: "setup.twoFaAccountRequires" })).toHaveAttribute(
      "data-disabled",
    );
  });

  it("offers a reset for a stored programmatic token", async () => {
    const info = {
      ...(BANK_PROVIDERS.find((provider) => provider.id === "oneZero") ?? BANK_PROVIDERS[0]),
      supportsProgrammaticTwoFactor: true,
    };
    const onResetToken = vi.fn();
    renderWithQuery(
      <TwoFactorSection
        info={info}
        requiresManualTwoFactor
        hasTwoFactorToken
        showResetButton
        onChangeManualFlag={vi.fn()}
        onResetToken={onResetToken}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "setup.twoFaResetButton" }));
    expect(onResetToken).toHaveBeenCalled();
  });

  it("moves past the intro step", async () => {
    const introDone = vi.fn();
    const user = userEvent.setup();
    stubFetch((input, init) =>
      String(input).startsWith("/api/profiles")
        ? !init?.method || init.method === "GET"
          ? jsonResponse([])
          : jsonResponse({ name: "Dana" })
        : jsonResponse({}),
    );
    renderWithQuery(
      <A11yProvider>
        <IntroStep onComplete={introDone} />
      </A11yProvider>,
    );

    const start = screen.getByRole("button", { name: /onboarding\.introStart/ });
    expect(start).toBeDisabled();
    const input = screen.getByRole("textbox");
    await waitFor(() => expect(input).toBeEnabled());
    await user.type(input, "Dana");
    await waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    await waitFor(() => expect(introDone).toHaveBeenCalled());
  });

  it("lets the connect step defer data setup", async () => {
    const onComplete = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<ConnectStep onComplete={onComplete} />);

    expect(screen.getByText("onboarding.connectTitle")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /onboarding\.connectFileTitle/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "onboarding.later" }));
    expect(onComplete).toHaveBeenCalled();
  });

  it("has no serious or critical axe violations on the workspace step", async () => {
    const { container } = renderWithQuery(<WorkspaceNameStep onComplete={vi.fn()} />);
    await expectNoSeriousA11yViolations(container);
  });
});
