import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Receipt } from "@/lib/api";
import { ReceiptsField } from "@/components/transactions/receipts-field";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const receipt: Receipt = {
  id: 7,
  transactionId: 5,
  originalName: "invoice.pdf",
  mime: "application/pdf",
  size: 2048,
  uploadedAt: "2026-01-05T00:00:00.000Z",
};

function receiptsFetch(receipts: Receipt[] = []) {
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/transactions/5/receipts" && method === "POST")
      return jsonResponse({ ...receipt, id: 8, originalName: "photo.pdf" }, 201);
    if (url === "/api/transactions/5/receipts") return jsonResponse({ receipts });
    if (url.startsWith("/api/receipts/") && method === "DELETE")
      return jsonResponse({ success: true });
    return jsonResponse({});
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ReceiptsField", () => {
  it("offers an add control without an empty list", async () => {
    receiptsFetch([]);
    renderWithQuery(<ReceiptsField transactionId={5} />);

    expect(await screen.findByText("receipts.title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "receipts.add" })).toBeEnabled();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("lists receipts and removes one by its labelled control", async () => {
    const fetchMock = receiptsFetch([receipt]);
    const user = userEvent.setup();
    renderWithQuery(<ReceiptsField transactionId={5} />);

    expect(await screen.findByText("invoice.pdf")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "receipts.remove" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/receipts/7",
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
  });

  it("uploads a chosen file to the transaction", async () => {
    const fetchMock = receiptsFetch([]);
    const user = userEvent.setup();
    const { container } = renderWithQuery(<ReceiptsField transactionId={5} />);

    await screen.findByRole("button", { name: "receipts.add" });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).not.toBeNull();
    await user.upload(
      input as HTMLInputElement,
      new File(["pdf"], "photo.pdf", { type: "application/pdf" }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/transactions/5/receipts",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const post = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input) === "/api/transactions/5/receipts" &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect((post?.[1] as RequestInit).body).toBeInstanceOf(FormData);
  });

  it("has no serious or critical axe violations with a receipt listed", async () => {
    receiptsFetch([receipt]);
    const { container } = renderWithQuery(<ReceiptsField transactionId={5} />);
    await screen.findByText("invoice.pdf");

    await expectNoSeriousA11yViolations(container);
  });
});
