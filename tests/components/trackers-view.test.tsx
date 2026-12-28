import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { TrackersView } from "@/components/planning/trackers-view";
import { renderWithQuery, jsonResponse, stubFetch } from "./helpers";

function mount(dimension: string, spent: number) {
  const requests: URLSearchParams[] = [];
  const tracker = {
    id: "sample",
    name: "Fixture",
    from: "2023-12-25",
    to: "2024-01-11",
    dimension,
    target: "Test",
    categoryIds: [],
    limit: 200,
  };
  stubFetch((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/preferences") return jsonResponse({ value: [tracker], revision: 1 });
    if (url.pathname === "/api/trackers/spend") {
      requests.push(url.searchParams);
      return jsonResponse({ spent });
    }
    if (url.pathname === "/api/summary") return jsonResponse({ categoriesWithData: [] });
    return jsonResponse([]);
  });
  renderWithQuery(<TrackersView />);
  return requests;
}
it.each(["tag", "account", "payee"])(
  "shows the %s total without selecting a category",
  async (dimension) => {
    const requests = mount(dimension, 124);
    await screen.findByText("62%");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "62");
    expect(Object.fromEntries(requests[0])).toEqual({
      from: "2023-12-25",
      to: "2024-01-11",
      target: "Test",
      dimension,
    });
  },
);
it.each([0, -20, 240])(
  "bounds the progress bar without changing a net spend of %i",
  async (spent) => {
    mount("tag", spent);
    await screen.findByText(spent / 2 + "%");
    await waitFor(() =>
      expect(screen.getByRole("progressbar")).toHaveAttribute(
        "aria-valuenow",
        String(Math.max(0, Math.min(100, spent / 2))),
      ),
    );
  },
);
