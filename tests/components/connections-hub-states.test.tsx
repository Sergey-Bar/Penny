import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionsHub } from "@/components/settings/connections-hub";
import type { Integration } from "@/lib/types";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/settings/bank",
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/lib/demo", () => ({ useDemoState: () => ({ data: { active: false } }) }));
vi.mock("@/components/settings/email-ingest-card", () => ({ EmailIngestCard: () => null }));
vi.mock("@/components/settings/sync-schedule-card", () => ({ SyncSchedule: () => null }));
vi.mock("@/components/settings/pension-report-import", () => ({ PensionReportImport: () => null }));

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
