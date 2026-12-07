import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HomeZeroState } from "@/components/home/home-zero-state";
import { renderWithQuery } from "./helpers";

vi.mock("@/lib/demo", () => ({
  startDemo: vi.fn(async () => ({ workspace: {}, profile: {} })),
  useDemoState: () => ({ data: undefined }),
}));

describe("first-run home", () => {
  it("shows one intentional card with the three ways in and the privacy line", () => {
    renderWithQuery(<HomeZeroState />);
    expect(screen.getByTestId("home-zero-state")).toBeInTheDocument();
    expect(screen.getByText("home.zeroState.title")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "home.zeroState.connectBank" })).toHaveAttribute(
      "href",
      "/settings/connections?tab=add",
    );
    expect(screen.getByRole("link", { name: "home.zeroState.importFile" })).toHaveAttribute(
      "href",
      "/settings/connections?tab=import",
    );
    expect(screen.getByRole("button", { name: "home.zeroState.demo" })).toBeInTheDocument();
    expect(screen.getByText("home.zeroState.privacy")).toBeInTheDocument();
  });
});
