import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect } from "vitest";
import { InsightsView } from "@/components/insights/insights-view";
import { renderWithQuery, stubFetch, jsonResponse } from "./helpers";

it("lets the household hide a confirmed or snoozed detection and restore it without editing a manual payment", async () => {
  const user = userEvent.setup();
  const row = {
    currency: "ILS",
    cadence: "monthly",
    lastDate: "2026-11-05",
    status: "suggested",
    expectedAmount: 100,
  };
  const target = {
    ...row,
    merchant: "Fixture",
    account: "SYNTH1234",
    provider: "max",
    reviewId: 4,
    reviewAfter: "2099-01-01",
  };
  let ignored = false;
  stubFetch((input, init) => {
    if (String(input) === "/api/insights/recurring/review") {
      const body = JSON.parse(String(init?.body));
      expect(body.reviewId).toBe(4);
      ignored = body.action === "ignore";
      return jsonResponse({ ok: true });
    }
    if (String(input) === "/api/insights")
      return jsonResponse({
        series: [
          { ...row, merchant: "Manual", manualId: 7, reviewId: -7 },
          { ...row, merchant: "Other", reviewId: 8 },
          { ...row, merchant: "Maybe", status: "candidate", reviewId: 9 },
          ...(ignored ? [] : [target]),
        ],
        ignoredSeries: ignored ? [target] : [],
        forecast: [],
        installments: { plans: [] },
      });
    return jsonResponse([]);
  });
  const { client } = renderWithQuery(<InsightsView part="recurring" />);
  const forecasts = ["cash-ahead", "balance-forecast", "periodic", "suggestions"];
  for (const key of forecasts) {
    client.setQueryDefaults([key], { gcTime: Infinity });
    client.setQueryData([key], {});
  }
  const buttons = await screen.findAllByText("insights.notSubscription");
  expect(buttons).toHaveLength(3);
  expect(screen.getByText("banks.max.name")).toBeVisible();
  expect(screen.getAllByText("insights.keepSubscription")).toHaveLength(3);
  await user.click(
    within(screen.getByText("Fixture").closest("li")!).getByText("insights.notSubscription"),
  );
  await user.click(await screen.findByText(/insights.ignoredSubscriptions/));
  for (const key of forecasts) expect(client.getQueryState([key])?.isInvalidated).toBe(true);
  expect(screen.getByText("••••1234")).toBeVisible();
  expect(screen.getByText("banks.max.name")).toBeVisible();
  await user.click(screen.getByText("insights.restoreSubscription"));
  expect(await screen.findAllByText("insights.notSubscription")).toHaveLength(3);
});
