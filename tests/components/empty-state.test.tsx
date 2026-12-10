import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmptyState as PremiumEmptyState } from "@/components/ui/empty-state";
import { EmptyState as InlineEmptyState, QueryState } from "@/components/ui/data-state";

describe("shared empty and query states", () => {
  it("renders the premium empty state with one action and a status role", () => {
    const onClick = vi.fn();
    render(
      <PremiumEmptyState
        title="No transactions yet"
        body="Import a statement to begin."
        action={<button onClick={onClick}>Import</button>}
      />,
    );
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByText("No transactions yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("renders the inline empty state as an alert when the caller asks", () => {
    render(<InlineEmptyState role="alert" title="Could not load" description="Try again." />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Could not load")).toBeTruthy();
  });

  it("renders skeleton, error with retry, empty and children", () => {
    const retry = vi.fn();
    const { rerender } = render(
      <QueryState loading>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByText("ready")).toBeNull();

    rerender(
      <QueryState error onRetry={retry}>
        <p>ready</p>
      </QueryState>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(retry).toHaveBeenCalledOnce();

    rerender(
      <QueryState empty emptyState={<p>nothing</p>}>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByText("nothing")).toBeTruthy();

    rerender(
      <QueryState>
        <p>ready</p>
      </QueryState>,
    );
    expect(screen.getByText("ready")).toBeTruthy();
  });
});
