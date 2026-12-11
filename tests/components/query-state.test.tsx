import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmptyState, QueryState } from "@/components/ui/data-state";

describe("EmptyState", () => {
  it("has the right live role and a described action", () => {
    render(
      <EmptyState
        title="Nothing here"
        description="Try another month."
        action={<button type="button">Connect</button>}
      />,
    );
    expect(screen.getByRole("status", { name: "Nothing here" })).toBeTruthy();
    expect(screen.getByText("Try another month.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
  });
});

describe("QueryState", () => {
  it("shows a busy skeleton while loading", () => {
    render(
      <QueryState loading>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText("ready")).toBeNull();
  });

  it("shows an alert with retry on error", () => {
    const retry = vi.fn();
    render(
      <QueryState error onRetry={retry}>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "dataState.retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("shows the empty status and renders children only when ready", () => {
    const { rerender } = render(
      <QueryState empty>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("ready")).toBeNull();

    rerender(
      <QueryState>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByText("ready")).toBeTruthy();
  });

  it("keeps the last good data visible with a stale status", () => {
    render(
      <QueryState stale staleLabel="Showing saved data">
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByRole("status").textContent).toContain("Showing saved data");
    expect(screen.getByText("ready")).toBeTruthy();
  });
});
