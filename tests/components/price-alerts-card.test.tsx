import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PriceAlertsCard } from "@/components/reports/price-alerts-card";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

describe("PriceAlertsCard", () => {
  it("shows the direction arrow for an above and a below alert", async () => {
    stubFetch(() =>
      jsonResponse({
        alerts: [
          {
            id: 1,
            symbol: "TEVA",
            direction: "above",
            price: 100,
            active: true,
            triggeredAt: null,
          },
          {
            id: 2,
            symbol: "WIX",
            direction: "below",
            price: 50,
            active: false,
            triggeredAt: "2026-12-04T08:00:00Z",
          },
        ],
      }),
    );
    renderWithQuery(<PriceAlertsCard />);

    expect(await screen.findByText("TEVA")).toBeInTheDocument();
    expect(screen.getByText(/[\u2191]/)).toBeInTheDocument();
    expect(screen.getByText(/[\u2193]/)).toBeInTheDocument();
    expect(screen.getByText("portfolios.triggered")).toBeInTheDocument();
  });
});
