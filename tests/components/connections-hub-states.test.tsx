import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionsHub } from "@/components/settings/connections-hub";
import type { Integration } from "@/lib/types";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));

// Credential fields check for optional translations. Keep the translator stable across renders.
vi.mock("next-intl", async () => {
  const intl = await import("../mocks/next-intl");
  const translators = new Map<string, ReturnType<typeof intl.useTranslations>>();
  return {
    ...intl,
    useTranslations(ns: string) {
      if (!translators.has(ns)) {
        translators.set(ns, Object.assign(intl.useTranslations(ns), { has: () => false }));
      }
      return translators.get(ns);
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/settings/bank",
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/lib/demo", () => ({ useDemoState: () => ({ data: { active: false } }) }));
vi.mock("@/components/settings/email-ingest-card", () => ({ EmailIngestCard: () => null }));
vi.mock("@/components/settings/sync-schedule-card", () => ({ SyncSchedule: () => null }));
vi.mock("@/components/settings/pension-report-import", () => ({ PensionReportImport: () => null }));
vi.mock("@/components/settings/investment-houses", () => ({ InvestmentHouses: () => null }));

const connected: Integration = {
  id: 1,
  provider: "hapoalim",
  label: "My account",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  lastSyncAt: "2026-01-02T08:00:00Z",
  transactionCount: 12,
  requiresManualTwoFactor: false,
  hasTwoFactorToken: false,
  consentedAt: "2026-01-01",
  consentedBy: "household",
  ownerProfileId: null,
  visibility: "shared",
  needsOwnerReview: true,
};

function stub(items: Integration[]) {
  return stubFetch((input) =>
    String(input).includes("/api/integrations") ? jsonResponse(items) : jsonResponse({}),
  );
}

beforeEach(() => {
  nav.search = "";
  nav.replace.mockClear();
});

describe("bank connection states (P-20)", () => {
  it("shows the empty state and opens the add tab", async () => {
    stub([]);
    const user = userEvent.setup();
    renderWithQuery(<ConnectionsHub />);

    expect(await screen.findByText("settings.connections.emptyTitle")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "settings.connections.tabAdd" }));
    expect(nav.replace).toHaveBeenCalledWith("/settings/bank?tab=add");
  });

  it("shows the load error and a retry action", async () => {
    stubFetch(() => {
      throw new Error("offline");
    });
    renderWithQuery(<ConnectionsHub />);
    expect(await screen.findByText("settings.bank.loadFailed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "settings.bank.retry" })).toBeInTheDocument();
  });

  it("shows the owner-review prompt and the connected card", async () => {
    stub([connected]);
    renderWithQuery(<ConnectionsHub />);
    expect(await screen.findByText("settings.connections.ownerReviewTitle")).toBeInTheDocument();
    expect(screen.getByText("My account")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "settings.connections.ownerReviewAction" }),
    ).toHaveAttribute("href", "/settings/household");
  });
});

describe("Add source with multiple logins", () => {
  const cal = { ...connected, provider: "cal", label: "First" };

  beforeEach(() => {
    nav.search = "tab=add";
  });

  it("opens a blank form directly for a new provider", async () => {
    stub([]);
    const user = userEvent.setup();
    renderWithQuery(<ConnectionsHub />);
    await user.click(
      await screen.findByRole("button", { name: "settings.bank.connect · banks.cal.name" }),
    );
    expect(await screen.findByLabelText("settings.bankDetail.accountLabel")).toHaveValue("");
  });

  it("dismisses the choice without reading or changing a saved login", async () => {
    const fetch = stub([cal]);
    const user = userEvent.setup();
    renderWithQuery(<ConnectionsHub />);
    await user.click(
      await screen.findByRole("button", { name: "settings.connections.manage · banks.cal.name" }),
    );
    await screen.findByRole("button", { name: "setup.bankAddAnother" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(
      fetch.mock.calls.some(([url]) => /^\/api\/(integrations\/|setup\/bank)/.test(String(url))),
    ).toBe(false);
  });

  it("adds a second login without loading or sending the first ID", async () => {
    const fetch = stubFetch((input) =>
      String(input) === "/api/integrations"
        ? jsonResponse([cal])
        : jsonResponse({ success: true, credentialId: 2 }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ConnectionsHub />);
    await user.click(
      await screen.findByRole("button", { name: "settings.connections.manage · banks.cal.name" }),
    );
    await user.click(await screen.findByRole("button", { name: "setup.bankAddAnother" }));
    await screen.findByLabelText("settings.bankDetail.accountLabel");
    for (const [field, value] of Object.entries({
      label: "Second",
      username: "fixture-b",
      password: "synthetic-b",
    })) {
      const input = document.getElementById("cal-" + field)!;
      expect(input).toHaveValue("");
      await user.type(input, value);
    }
    await user.click(screen.getByRole("button", { name: "common.save" }));
    const saves = fetch.mock.calls.filter(([url]) => String(url) === "/api/setup/bank");
    expect(saves).toHaveLength(1);
    const body = JSON.parse(String(saves[0][1]?.body));
    expect(body).toMatchObject({ provider: "cal", label: "Second" });
    expect(body).not.toHaveProperty("credentialId");
    expect(fetch.mock.calls.some(([url]) => String(url).startsWith("/api/integrations/"))).toBe(
      false,
    );
  });

  it("only loads the connection explicitly selected for editing", async () => {
    const fetch = stubFetch((input) =>
      String(input) === "/api/integrations"
        ? jsonResponse([cal, { ...cal, id: 2, label: "Second" }, { ...connected, id: 3 }])
        : jsonResponse({
            label: "Second",
            credentials: null,
            requiresManualTwoFactor: false,
            hasTwoFactorToken: false,
          }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ConnectionsHub />);
    await user.click(
      await screen.findByRole("button", { name: "settings.connections.manage · banks.cal.name" }),
    );
    expect(screen.queryByText(connected.label)).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /manage · Second/ }));
    await waitFor(() =>
      expect(screen.getByLabelText("settings.bankDetail.accountLabel")).toHaveValue("Second"),
    );
    const requests = fetch.mock.calls.map(([url]) => String(url));
    expect(requests).toContain("/api/integrations/2");
    expect(requests).not.toContain("/api/integrations/1");
  });
});
