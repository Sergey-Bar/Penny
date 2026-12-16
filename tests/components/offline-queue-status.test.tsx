import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineQueueStatus } from "@/components/v3/offline-queue-status";
import { expectNoSeriousA11yViolations } from "./helpers";

const queue = vi.hoisted(() => ({
  list: vi.fn(),
  snapshot: vi.fn(),
  recover: vi.fn(),
  flush: vi.fn(),
  retry: vi.fn(),
  discard: vi.fn(),
}));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
const queryClient = vi.hoisted(() => ({ invalidateQueries: vi.fn() }));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `offlineQueue.${key}:${JSON.stringify(values)}` : `offlineQueue.${key}`,
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => queryClient }));
vi.mock("@/lib/offline", () => ({
  getOfflineQueue: () => queue,
  offlineStorageIsMemory: () => false,
  OFFLINE_QUEUE_EVENT: "offline-queue-test",
}));

const request = {
  id: "key-1",
  url: "/api/v3/transactions/manual",
  method: "POST" as const,
  body: "{}",
  headers: {},
  label: "transaction",
  createdAt: 1,
  attempts: 0,
  nextAttemptAt: 1,
  state: "pending" as const,
  lastError: null,
  lastStatus: null,
};

describe("OfflineQueueStatus", () => {
  beforeEach(() => {
    queue.list.mockReset().mockResolvedValue([request]);
    queue.snapshot.mockReset().mockResolvedValue({
      total: 1,
      pending: 1,
      inflight: 0,
      failed: 0,
      oldestCreatedAt: 1,
      nextRetryAt: 1,
    });
    queue.recover.mockReset().mockResolvedValue(0);
    queue.flush.mockReset().mockResolvedValue({ applied: 0, failed: 0, remaining: 1 });
    queue.retry.mockReset().mockResolvedValue(undefined);
    queue.discard.mockReset().mockResolvedValue(undefined);
    router.refresh.mockReset();
    queryClient.invalidateQueries.mockReset();
  });

  it("shows pending work, opens the panel and flushes on demand", async () => {
    const { container } = render(<OfflineQueueStatus />);
    const trigger = await screen.findByRole("button", {
      name: 'offlineQueue.pending:{"count":1}',
    });
    fireEvent.click(trigger);
    expect(await screen.findByText("offlineQueue.title")).toBeInTheDocument();
    expect(screen.getByText("offlineQueue.labels.transaction")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "offlineQueue.syncNow" }));
    await waitFor(() => expect(queue.flush).toHaveBeenCalled());
    await expectNoSeriousA11yViolations(container);
  });

  it("offers retry and discard for a failed request", async () => {
    queue.list.mockResolvedValue([
      { ...request, state: "failed" as const, lastStatus: 400, lastError: "HTTP 400 bad_money" },
    ]);
    queue.snapshot.mockResolvedValue({
      total: 1,
      pending: 0,
      inflight: 0,
      failed: 1,
      oldestCreatedAt: 1,
      nextRetryAt: null,
    });

    render(<OfflineQueueStatus />);
    fireEvent.click(await screen.findByRole("button", { name: 'offlineQueue.failed:{"count":1}' }));
    expect(screen.getByText(/offlineQueue.failedHint/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "offlineQueue.retry" }));
    await waitFor(() => expect(queue.retry).toHaveBeenCalledWith("key-1"));
    await waitFor(() => expect(queue.discard).not.toHaveBeenCalled());
  });

  it("renders nothing when the queue is empty", async () => {
    queue.list.mockResolvedValue([]);
    queue.snapshot.mockResolvedValue({
      total: 0,
      pending: 0,
      inflight: 0,
      failed: 0,
      oldestCreatedAt: null,
      nextRetryAt: null,
    });
    const { container } = render(<OfflineQueueStatus />);
    await waitFor(() => expect(queue.list).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
