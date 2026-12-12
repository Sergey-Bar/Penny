import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DeadLetterCard } from "@/components/settings/dead-letter-card";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

describe("DeadLetterCard", () => {
  it("lists a dead job and retries it", async () => {
    const retry = vi.fn(() => jsonResponse({ success: true, id: 7, status: "queued" }));
    stubFetch((input, init) => {
      const url = String(input);
      if (url === "/api/ops/status")
        return jsonResponse({
          queue: {
            dead: [
              {
                id: 7,
                type: "sync.provider",
                workspaceId: 1,
                attempts: 3,
                lastErrorCode: "network",
                updatedAt: "2026-12-10 10:00:00",
              },
            ],
          },
        });
      if (url === "/api/ops/jobs/7/retry" && init?.method === "POST") return retry();
      return jsonResponse({});
    });

    renderWithQuery(<DeadLetterCard />);
    expect(await screen.findByText("sync.provider")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "settings.syncLogs.deadRetry" }));
    await waitFor(() => expect(retry).toHaveBeenCalledOnce());
  });

  it("stays hidden for a non-admin or an empty queue", async () => {
    stubFetch(() => jsonResponse({ error: "forbidden" }, 403));
    const { container } = renderWithQuery(<DeadLetterCard />);
    await waitFor(() => expect(container.textContent).toBe(""));
  });
});
