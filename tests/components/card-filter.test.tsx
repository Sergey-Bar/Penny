import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CardBadge } from "@/components/transactions/card-badge";
import { CardFilter } from "@/components/transactions/card-filter";
import { renderWithQuery } from "./helpers";

const cards = [
  { id: 7, provider: "visa", currency: "ILS", last4: "1234", nickname: "Daily" },
  { id: 8, provider: "mastercard", currency: "USD", last4: null, nickname: "" },
];

describe("CardFilter", () => {
  it("lists cards and reports the selected card", () => {
    const onChange = vi.fn();
    renderWithQuery(<CardFilter cards={cards} canEdit={false} onChange={onChange} />);
    const select = screen.getByLabelText("transactions.filterCard");
    expect(select.querySelectorAll("option")).toHaveLength(3);
    expect(select.textContent).toContain("Daily");
    fireEvent.change(select, { target: { value: "7" } });
    expect(onChange).toHaveBeenCalledWith(7);
    fireEvent.change(select, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("renders nothing when there are no cards and no active card filter", () => {
    const { container } = renderWithQuery(
      <CardFilter cards={[]} canEdit onChange={() => undefined} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("CardBadge", () => {
  it("prefers the nickname and shows the last four digits", () => {
    renderWithQuery(<CardBadge card={cards[0]} />);
    expect(screen.getByText("Daily")).toBeInTheDocument();
    expect(screen.getByText("1234")).toBeInTheDocument();
  });
});
