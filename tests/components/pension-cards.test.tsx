import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PensionCards } from "@/components/investments/pension-cards";
import { PensionDivisionCard } from "@/components/life/pension-division-card";
import { SuggestionsCard } from "@/components/home/suggestions-card";
import type { PensionHolding } from "@/lib/pension-overview";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const fund = (over: Partial<PensionHolding>): PensionHolding => ({
  assetId: 1,
  name: "Pension fund",
  type: "pension",
  member: null,
  provider: null,
  status: "active",
  balance: 120_000,
  balanceAsOf: "2026-06-30",
  joinDate: "2015-01-01",
  lastDeposit: "2026-11-01",
  regularDeposit: 1_200,
  feeDeposit: 1.5,
  feeBalance: 0.15,
  liquidityDate: null,
  reportAsOf: "2026-06-30",
  reportId: "2",
  ...over,
});

describe("pension investment cards", () => {
  it("lists study-fund liquidity dates and inactive funds with fees and a generic action", async () => {
    const { container } = renderWithQuery(
      <PensionCards
        holdings={[
          fund({
            assetId: 1,
            name: "Study fund",
            type: "study_fund",
            joinDate: "2020-01-15",
            balance: 55_000,
          }),
          fund({
            assetId: 2,
            name: "Old pension",
            status: "inactive",
            balance: 12_000,
            feeDeposit: null,
            feeBalance: 0.4,
          }),
          fund({
            assetId: 3,
            name: "Active pension",
            status: "active",
          }),
        ]}
      />,
    );

    expect(screen.getByText("investments.liquidity.title")).toBeInTheDocument();
    expect(screen.getByText("Study fund")).toBeInTheDocument();
    expect(screen.getByText("investments.liquidity.date", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("investments.inactiveFunds.title")).toBeInTheDocument();
    expect(screen.getByText("Old pension")).toBeInTheDocument();
    expect(screen.getByText("investments.inactiveFunds.actionMerge")).toBeInTheDocument();
    await expectNoSeriousA11yViolations(container);
  });

  it("renders nothing when there is no pension data", () => {
    const { container } = renderWithQuery(<PensionCards holdings={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the separation checklist with official links and an estimate note", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.endsWith("/api/settings"))
        return jsonResponse({
          household: {
            members: [],
            incomeShape: null,
            moneyStyle: null,
            gentleMode: false,
            gentleSuggestionDismissed: false,
            welcomeDismissed: false,
            events: [
              { id: "1", type: "movedIn", date: "2020-01-01" },
              { id: "2", type: "divorce", date: "2026-06-01" },
            ],
          },
        });
      if (url.endsWith("/api/assets"))
        return jsonResponse({
          assets: [],
          pension: [fund({ assetId: 1, name: "Pension fund", joinDate: "2018-01-01" })],
        });
      if (url.endsWith("/api/assets/history"))
        return jsonResponse({
          byAsset: {
            1: [
              { date: "2020-01-01", valueIls: 50_000 },
              { date: "2026-06-01", valueIls: 120_000 },
            ],
          },
          byProvider: {},
        });
      return jsonResponse({});
    });
    renderWithQuery(<PensionDivisionCard />);

    expect(await screen.findByText("life.pensionDivision.title")).toBeInTheDocument();
    expect(screen.getByText("life.pensionDivision.start")).toBeInTheDocument();
    expect(screen.getByText("life.pensionDivision.checkActuary")).toBeInTheDocument();
    expect(screen.getByText(/life\.pensionDivision\.estimate/)).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links.some((link) => link.getAttribute("href")?.includes("kolzchut.org.il"))).toBe(true);
    expect(links.some((link) => link.getAttribute("href")?.includes("gov.il"))).toBe(true);
  });

  it("renders a pension-gap suggestion with its Gemel-Net source", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.endsWith("/api/suggestions"))
        return jsonResponse({
          suggestions: [
            {
              key: "pensionGap:2:2026-10",
              type: "pensionGap",
              name: "Old pension",
              member: "Dana",
              expectedMonth: "2026-10",
              lastDeposit: "2026-09-10",
              monthsMissing: 3,
              thresholdMonths: 2,
              regularDeposit: 1_200,
            },
          ],
          insights: [],
          dismissed: [],
          stageHints: [],
          donations: [],
        });
      return jsonResponse({});
    });
    renderWithQuery(<SuggestionsCard />);

    expect(await screen.findByText("suggestions.pensionGap")).toBeInTheDocument();
    expect(screen.getByText("suggestions.pensionGapSource")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "suggestions.pensionGapSource" })).toHaveAttribute(
      "href",
      "https://gemelnet.cma.gov.il",
    );
  });
});
