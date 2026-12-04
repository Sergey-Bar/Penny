import { render, screen, waitFor } from "@testing-library/react";
import { useQuery } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("sonner", () => ({ toast: { error: toastError } }));

import { QueryProvider } from "@/components/query-provider";

function FailingQuery({ message }: { message: string }) {
  const query = useQuery({
    queryKey: ["query-provider-test", message],
    queryFn: async () => {
      throw new Error(message);
    },
    retry: false,
  });
  return <p>{query.isError ? "failed" : "loading"}</p>;
}

describe("QueryProvider", () => {
  it("shows a toast when a query fails instead of leaving an empty state", async () => {
    render(
      <QueryProvider>
        <FailingQuery message="Could not load the budget" />
      </QueryProvider>,
    );

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not load the budget"));
    expect(screen.getByText("failed")).toBeInTheDocument();
  });

  it("does not toast a query that resolves", async () => {
    function WorkingQuery() {
      const query = useQuery({
        queryKey: ["query-provider-ok"],
        queryFn: async () => "data",
        retry: false,
      });
      return <p>{query.data ?? "loading"}</p>;
    }

    render(
      <QueryProvider>
        <WorkingQuery />
      </QueryProvider>,
    );

    expect(await screen.findByText("data")).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });
});
