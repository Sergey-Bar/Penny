import { readFileSync } from "node:fs";
import path from "node:path";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BenefitsHub } from "@/components/benefits/benefits-hub";
import { OfferCard } from "@/components/benefits/offer-card";
import type { Suggestion, SuggestionTxn } from "@/lib/suggestions";
import { matchBenefits, parseBenefitCatalog, type BenefitOffer } from "@/lib/benefits";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "data", "benefits.json"), "utf8"),
) as unknown;
const offers = parseBenefitCatalog(raw);
const TODAY = "2026-12-22";

const tx = (
  date: string,
  description: string,
  amount: number,
  kind = "expense",
): SuggestionTxn => ({ date, description, amount, kind });

const txns = [
  ...Array.from({ length: 6 }, (_, index) => {
    const month = String(index + 1).padStart(2, "0");
    return tx(`2026-${month}-01`, "דמי ניהול חשבון", -30);
  }),
  ...Array.from({ length: 6 }, (_, index) => {
    const month = String(index + 1).padStart(2, "0");
    return tx(`2026-${month}-10`, "Salary", 12_000, "income");
  }),
];

const fees: Suggestion = { key: "fees:2026", type: "fees", yearly: 300, count: 6 };
const matches = matchBenefits({
  suggestions: [fees],
  transactions: txns,
  today: TODAY,
  catalog: offers,
  locale: "he",
  checking: 20_000,
});

function stubSuggestions(payload: unknown, status = 200) {
  return stubFetch((input) => {
    if (String(input) === "/api/suggestions") return jsonResponse(payload, status);
    return jsonResponse({});
  });
}

const emptyPayload = {
  suggestions: [],
  benefitMatches: [],
  benefitPersonalization: true,
  dismissed: [],
  stageHints: [],
};

describe("BenefitsHub", () => {
  it("shows the disclosure, a match reason, saving basis and a sponsored external link", async () => {
    stubSuggestions({ ...emptyPayload, suggestions: [fees], benefitMatches: matches });
    const view = renderWithQuery(<BenefitsHub offers={offers} today={TODAY} />);

    expect(await screen.findByText("benefits.disclosure")).toBeInTheDocument();
    expect(await screen.findByText("benefits.savingBasis")).toBeInTheDocument();
    expect(screen.getAllByText(/דמי ניהול חשבון/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₪300/).length).toBeGreaterThan(0);
    const link = screen
      .getAllByRole("link", { name: /benefits.openOffer/ })
      .find(
        (entry) =>
          entry.getAttribute("href") ===
          offers.find((offer) => offer.id === "onezero-bank")!.ctaUrl,
      )!;
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("sponsored");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(
      screen
        .getAllByRole("link", { name: /benefits.termsLink/ })
        .some(
          (entry) =>
            entry.getAttribute("href") ===
            offers.find((offer) => offer.id === "onezero-bank")!.termsUrl,
        ),
    ).toBe(true);
    await expectNoSeriousA11yViolations(view.container);
  });

  it("switches to the full catalogue and renders every active offer", async () => {
    stubSuggestions({ ...emptyPayload, suggestions: [fees], benefitMatches: matches });
    renderWithQuery(<BenefitsHub offers={offers} today={TODAY} />);
    await screen.findByText("benefits.disclosure");
    await userEvent.click(screen.getByRole("button", { name: "benefits.all" }));
    expect(window.location.search).toContain("filter=all");
    expect(screen.getAllByRole("article")).toHaveLength(offers.length);
    expect(screen.getByText("ONE ZERO")).toBeInTheDocument();
    expect(screen.getByText("RiseUp")).toBeInTheDocument();
  });

  it("shows the empty state when no match is data-backed", async () => {
    stubSuggestions(emptyPayload);
    renderWithQuery(<BenefitsHub offers={offers} today={TODAY} />);
    expect(await screen.findByText("benefits.forYouEmptyTitle")).toBeInTheDocument();
    expect(screen.getByText("benefits.forYouEmpty")).toBeInTheDocument();
  });

  it("shows a retry on a load error", async () => {
    stubSuggestions({}, 500);
    renderWithQuery(<BenefitsHub offers={offers} today={TODAY} />);
    expect(await screen.findByText("dataState.error")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "dataState.retry" })).toBeInTheDocument();
  });

  it("does not ask for data when there are no active offers", async () => {
    stubSuggestions(emptyPayload);
    const expired = offers.map((offer) => ({ ...offer, validUntil: "2026-01-01" }));
    renderWithQuery(<BenefitsHub offers={expired} today={TODAY} />);
    expect(await screen.findByText("benefits.allEmptyTitle")).toBeInTheDocument();
  });

  it("explains that matching is off instead of asking for more data", async () => {
    stubSuggestions({ ...emptyPayload, benefitPersonalization: false });
    renderWithQuery(<BenefitsHub offers={offers} today={TODAY} />);
    expect(await screen.findByText("benefits.personalizationOffTitle")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "benefits.personalizationOffCta" })).toHaveAttribute(
      "href",
      "/settings/general",
    );
  });

  it("shows a retry when the catalogue itself cannot be read", () => {
    stubSuggestions(emptyPayload);
    renderWithQuery(<BenefitsHub offers={[]} today={TODAY} catalogError />);
    expect(screen.getByText("benefits.loadError")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /benefits.retry/ })).toBeInTheDocument();
  });

  it("marks a whole stale catalogue in All", async () => {
    stubSuggestions(emptyPayload);
    const stale = offers.map((offer) => ({ ...offer, lastVerified: "2025-01-01" }));
    renderWithQuery(<BenefitsHub offers={stale} today={TODAY} />);
    await userEvent.click(screen.getByRole("button", { name: "benefits.all" }));
    expect(screen.getByText("benefits.staleCatalog")).toBeInTheDocument();
    expect(screen.getAllByText("benefits.stale").length).toBeGreaterThan(0);
  });

  it("does not render review-only findings as partner offers", async () => {
    const review = matchBenefits({
      suggestions: [{ key: "interest:2026", type: "interest", yearly: 420 }],
      transactions: txns,
      today: TODAY,
      catalog: offers,
      locale: "he",
      checking: 20_000,
    });
    stubSuggestions({ ...emptyPayload, benefitMatches: review });
    renderWithQuery(<BenefitsHub offers={offers} today={TODAY} />);
    expect(await screen.findByText("benefits.noEligibleTitle")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "benefits.browseAll" }));
    expect(screen.getAllByRole("article")).toHaveLength(offers.length);
    // The finding has its own place, with no partner link inside it.
    const findings = screen.getByRole("region", { name: "benefits.findingsTitle" });
    expect(within(findings).getByText("benefits.perYear")).toBeInTheDocument();
    expect(within(findings).queryByRole("link", { name: /benefits.openOffer/ })).toBeNull();
  });
});

describe("OfferCard", () => {
  it("renders the Russian translation when asked", () => {
    const offer = offers.find((entry) => entry.id === "ibi-trade") as BenefitOffer;
    renderWithQuery(<OfferCard offer={offer} locale="ru" today={TODAY} />);
    expect(screen.getByText(/300 ₪ на торговый счёт/)).toBeInTheDocument();
    expect(screen.getAllByText(/новых клиентов/).length).toBeGreaterThan(0);
  });

  it("does not render an expired or not-yet-valid offer", () => {
    const offer = offers.find((entry) => entry.id === "onezero-bank") as BenefitOffer;
    const expired = renderWithQuery(
      <OfferCard offer={{ ...offer, validUntil: "2026-01-01" }} locale="he" today={TODAY} />,
    );
    expect(expired.container.querySelector("article")).toBeNull();
    const future = renderWithQuery(
      <OfferCard
        offer={{ ...offer, validFrom: "2027-01-01", lastVerified: "2027-01-01" }}
        locale="he"
        today={TODAY}
      />,
    );
    expect(future.container.querySelector("article")).toBeNull();
  });

  it("marks a stale offer and never auto-fills the referral code", () => {
    const found = offers.find((entry) => entry.id === "onezero-bank") as BenefitOffer;
    const offer = { ...found, validUntil: null }; // an expired offer shows another label
    renderWithQuery(<OfferCard offer={offer} locale="he" today="2027-06-01" />);
    expect(screen.getByText("benefits.stale")).toBeInTheDocument();
    expect(screen.getByText("SBRARZA3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "benefits.copyCode" })).toBeInTheDocument();
  });
});
