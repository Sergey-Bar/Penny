import { it, expect, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { screen, waitFor } from "@testing-library/react";
import { renderWithQuery } from "./helpers";
import { AccountForecastCard } from "@/components/insights/account-forecast-card";
import { EXTERNAL_BANK } from "@/lib/balance-forecast";
vi.mock("@/hooks/use-gentle", () => ({ useGentle: () => false }));
const save = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({
  setCardBankLink: save,
  getBalanceForecast: async () => {
    const date = "2026-01-01";
    const base = {
      points: [],
      lowest: { date, amount: 0 },
      shortfall: { amount: 0 },
      endBalance: 0,
    };
    return {
      accounts: {
        asOf: date,
        horizonEnd: date,
        accounts: [{ ...base, account: "bank", name: "Sample" }],
        total: { ...base, account: "total" },
        cardBanks: [
          { card: "a", cardRef: "ref-a", cardName: "Card A", bank: "bank", inferred: true },
          { card: "b", cardRef: "ref-b", cardName: "Card B", bank: EXTERNAL_BANK, inferred: false },
        ],
      },
    };
  },
}));
it("distinguishes a guessed account from a disconnected bank", async () => {
  renderWithQuery(<AccountForecastCard />);
  expect(await screen.findByText("ahead.externalHint")).toBeVisible();
  expect(screen.getByText("ahead.externalBank")).toBeVisible();
  expect(screen.getByText(/ahead.autoBank.*Sample/)).toBeVisible();
  expect(screen.queryByText(EXTERNAL_BANK)).toBeNull();
});

it("submits the stable card reference for an external bank and clears it for automatic mode", async () => {
  const user = userEvent.setup();
  const { client } = renderWithQuery(<AccountForecastCard />);
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await user.click(await screen.findByRole("combobox", { name: /Card A/ }));
  await user.click(await screen.findByRole("option", { name: "ahead.externalBank" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith("ref-a", EXTERNAL_BANK));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["cash-ahead"] });
  await user.click(screen.getByRole("combobox", { name: /Card B/ }));
  await user.click(await screen.findByRole("option", { name: "ahead.autoBank" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith("ref-b", null));
});
