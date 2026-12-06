import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CalendarView } from "@/components/calendar/calendar-view";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

describe("CalendarView empty state", () => {
  it("explains the empty month and keeps the add form usable", async () => {
    stubFetch((input) => {
      if (String(input).includes("/api/calendar")) return jsonResponse({ events: [] });
      return jsonResponse({});
    });
    const user = userEvent.setup();
    const { container } = renderWithQuery(<CalendarView />);

    expect(await screen.findByText("calendarPage.empty")).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "calendarPage.add" });
    expect(submit).toBeDisabled();

    const title = screen.getByPlaceholderText("calendarPage.placeholder");
    await user.type(title, "Synthetic reminder");
    expect(submit).toBeEnabled();
    expect(screen.getByDisplayValue("Synthetic reminder")).toBeInTheDocument();

    await expectNoSeriousA11yViolations(container);
  });
});
