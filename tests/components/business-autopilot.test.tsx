import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BusinessAutopilot } from "@/components/business/business-autopilot";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const profile = {
  enabled: true,
  profile: {
    mode: "osek_murshe",
    vatRegistered: true,
    vatFrequency: "monthly",
    pricesIncludeVat: false,
    taxReservePct: 30,
    fiscalYear: 2026,
  },
};

function businessFetch() {
  return stubFetch((input) => {
    const url = String(input);
    if (url === "/api/v3/business/profile") return jsonResponse(profile);
    if (url === "/api/v3/business/vat")
      return jsonResponse({
        estimate: {
          from: "2027-01-01",
          to: "2027-01-31",
          period: { year: 2027, frequency: "monthly" },
          rate: 0.18,
          source: {
            year: 2027,
            checkedAt: "2026-12-04",
            url: "https://www.gov.il/he/departments/israel_tax_authority",
            status: "stale",
          },
          pricesIncludeVat: false,
          output: { net: 0, vat: 0, gross: 0 },
          input: { net: 0, vat: 0, gross: 0 },
          payable: 0,
          carryForward: 0,
          note: "Planning figures only.",
        },
        deadlines: [
          {
            date: "2027-01-15",
            label: "VAT report",
            kind: "vat",
            source: "Tax Authority",
            year: 2027,
            checkedAt: "2026-12-04",
            status: "stale",
          },
        ],
      });
    return jsonResponse({});
  });
}

describe("BusinessAutopilot", () => {
  it("marks a stale tax pack and shows its checked date", async () => {
    businessFetch();
    renderWithQuery(<BusinessAutopilot />);

    expect((await screen.findAllByText("business.stale")).length).toBeGreaterThan(0);
    expect(screen.getByText("business.checkedAt")).toBeInTheDocument();
    expect(screen.getAllByText("business.stale")[0].closest("span")).toBeTruthy();
  });

  it("has no serious or critical axe violations", async () => {
    businessFetch();
    const { container } = renderWithQuery(<BusinessAutopilot />);
    await screen.findAllByText("business.stale");
    await expectNoSeriousA11yViolations(container as HTMLElement);
  });
});
