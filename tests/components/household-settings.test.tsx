import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { HouseholdSettings } from "@/components/household/household-settings";
import { EMPTY_HOUSEHOLD } from "@/lib/household";
import { renderWithQuery } from "./helpers";

vi.mock("@/components/layout/workspace-switcher", () => ({
  useProfiles: () => ({ profiles: [] }),
}));
vi.mock("@/components/household/member-budgets-card", () => ({ MemberBudgetsCard: () => null }));
vi.mock("@/hooks/use-household", () => ({
  useHousehold: () => ({
    household: {
      ...EMPTY_HOUSEHOLD,
      members: [
        { id: "adult", name: "Parent", role: "self" },
        { id: "kid", name: "Child", role: "child", allowanceRecipientId: "adult" },
      ],
    },
    loading: false,
    save: vi.fn(),
  }),
}));

it("links to access management and visibly labels the child allowance selector", () => {
  renderWithQuery(<HouseholdSettings />);
  expect(screen.getByRole("link", { name: "access.peoplePermissionsAndDevices" })).toHaveAttribute(
    "href",
    "/access",
  );
  const label = screen.getByText("household.allowanceRecipient");
  expect(label).toBeVisible();
  const select = screen.getByLabelText("household.allowanceRecipient");
  expect(select).toHaveAttribute("role", "combobox");
  expect(select).toHaveTextContent("Parent");
});
