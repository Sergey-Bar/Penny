import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { TransactionsPage } from "@/components/transactions/transactions-page";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

vi.mock("@/components/layout/app-shell", () => ({ PageHeader: () => null }));
vi.mock("@/components/transactions/upcoming-charges", () => ({ UpcomingCharges: () => null }));
vi.mock("@/components/transactions/cash-wallet-card", () => ({ CashWalletCard: () => null }));
vi.mock("@/components/ai-not-connected-banner", () => ({ AINotConnectedBanner: () => null }));

it("offers income categories when selecting a credit in All activity", async () => {
  const user = userEvent.setup();
  stubFetch((input) => {
    const { pathname, searchParams } = new URL(String(input), "http://localhost");
    if (pathname === "/api/transactions/summary") {
      return jsonResponse({ income: { total: 50 }, expense: { total: 0 }, net: 50 });
    }
    if (pathname === "/api/transactions") {
      return jsonResponse({
        transactions: [
          {
            id: 1,
            accountNumber: "A",
            date: "2026-01-05",
            kind: "income",
            description: "Fixture credit",
            chargedAmount: 50,
            chargedCurrency: "ILS",
            originalAmount: 50,
            originalCurrency: "ILS",
            status: "completed",
            provider: "manual",
          },
        ],
        total: 1,
      });
    }
    if (pathname === "/api/preferences") return jsonResponse({ value: null, revision: 0 });
    if (pathname === "/api/overview") return jsonResponse({ period: { months: [] }, monthly: [] });
    if (pathname === "/api/categories" && !searchParams.has("kind"))
      return jsonResponse([{ id: 2, name: "Fixture rent", kind: "income", parentId: null }]);
    if (pathname === "/api/categories" || pathname === "/api/integrations") return jsonResponse([]);
    return jsonResponse({});
  });
  renderWithQuery(<TransactionsPage />);
  await user.click((await screen.findAllByLabelText("transactions.selectRow"))[0]);
  const picker = screen.getByRole("combobox", {
    name: "transactions.categoryForSelectedTransactions",
  });
  expect(within(picker).getByRole("option", { name: /Fixture rent/ })).toBeInTheDocument();
});
