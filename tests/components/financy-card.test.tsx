import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FinancyCard } from "@/components/settings/financy-card";
import type { Integration } from "@/lib/types";
import { renderWithQuery } from "./helpers";

const connected = {
  id: 7,
  provider: "financy",
  label: "Financy household",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  lastSyncAt: null,
  transactionCount: 0,
  requiresManualTwoFactor: false,
  hasTwoFactorToken: false,
} satisfies Integration;

describe("FinancyCard", () => {
  it("is the primary open-banking entry and opens the connection sheet", async () => {
    const user = userEvent.setup();
    const onConnect = vi.fn();
    renderWithQuery(<FinancyCard connected={null} onConnect={onConnect} onOpen={vi.fn()} />);

    expect(screen.getByText("settings.financy.title")).toBeInTheDocument();
    expect(screen.getByText("settings.financy.point2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "settings.financy.connect" }));
    expect(onConnect).toHaveBeenCalledOnce();
  });

  it("manages an existing Financy connection without reconnecting", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    renderWithQuery(<FinancyCard connected={connected} onConnect={vi.fn()} onOpen={onOpen} />);

    expect(screen.getByText("Financy household")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "settings.financy.manage" }));
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
