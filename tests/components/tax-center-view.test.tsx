import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { TaxCenterView } from "@/components/tax/tax-center-view";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

it("opens the overview and data tabs with a local login", async () => {
  const user = userEvent.setup();
  stubFetch((input) =>
    String(input) === "/api/tax/summary"
      ? jsonResponse({ summary: {}, lots: [], sales: [], dividends: [] })
      : jsonResponse({ code: "unauthorized" }, 401),
  );
  renderWithQuery(<TaxCenterView />);
  expect(await screen.findByText("tax.emptyTitle")).toBeVisible();
  for (const [tab, action] of [
    ["lots", "addLot"],
    ["sales", "recordSale"],
    ["dividends", "addDividend"],
  ]) {
    await user.click(screen.getByRole("tab", { name: "tax.tabs." + tab }));
    expect(screen.getByRole("button", { name: "tax." + action })).toBeVisible();
  }
});

it("keeps static tabs usable during a ledger failure and never retries against SQLite", async () => {
  const user = userEvent.setup();
  const fetch = stubFetch(() => jsonResponse({ code: "postgres_not_configured" }, 503));
  renderWithQuery(<TaxCenterView mode="v3" />);
  expect(await screen.findByText("tax.loadFailed")).toBeVisible();
  await user.click(screen.getByRole("tab", { name: "tax.tabs.checklist" }));
  expect(screen.getByText("tax.formsTitle")).toBeVisible();
  await user.click(screen.getByRole("tab", { name: "tax.tabs.obligations" }));
  expect(screen.getByText("tax.obligations.disclaimer")).toBeVisible();
  await user.click(screen.getByRole("tab", { name: "tax.tabs.sales" }));
  expect(screen.getByText("tax.loadFailed")).toBeVisible();
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/api/v3/tax/summary"]);
});
