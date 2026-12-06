import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PipMemorySection } from "@/components/settings/pip-memory-section";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const memory = {
  id: 1,
  kind: "goal",
  key: "emergency_fund",
  value: { target: 30_000, by: "2027-06" },
  source: "user",
  confidence: 0.9,
  expiresAt: null,
  createdAt: "2026-12-01 10:00:00",
  updatedAt: "2026-12-01 10:00:00",
};

function stub(provider = "openai") {
  return stubFetch((input, init) => {
    const url = String(input);
    if (url.endsWith("/api/pip/status"))
      return jsonResponse({
        enabled: true,
        provider,
        scopes: ["minimized_facts", "tool_results"],
        consent: [],
      });
    if (url.endsWith("/api/pip/memory") && (!init?.method || init.method === "GET"))
      return jsonResponse({ memory: [memory] });
    if (url.endsWith("/api/pip/what-sees"))
      return jsonResponse({
        provider,
        willSendFacts: false,
        sendsRawRows: false,
        redaction: {
          accounts: "masked_to_last_4",
          transactions: "aggregated_or_top_rows",
          credentials: "never",
        },
      });
    return jsonResponse({});
  });
}

describe("PipMemorySection", () => {
  it("shows a readable memory sentence and edits it by id", async () => {
    const fetchMock = stub();
    const user = userEvent.setup();
    renderWithQuery(<PipMemorySection />);

    expect(await screen.findByText(/emergency_fund/)).toBeInTheDocument();
    expect(screen.getByText(/target: 30000/)).toBeInTheDocument();
    expect(screen.getByText("settings.pip.details")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "settings.pip.edit" }));
    const value = screen.getByDisplayValue(/target/);
    await user.clear(value);
    await user.type(value, "50000");
    await user.click(screen.getByRole("button", { name: "settings.pip.saveEdit" }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith("/api/pip/memory") && init?.method === "PUT",
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        id: 1,
        kind: "goal",
        key: "emergency_fund",
        value: 50000,
      });
    });
  });

  it("deletes a memory row", async () => {
    const fetchMock = stub();
    const user = userEvent.setup();
    renderWithQuery(<PipMemorySection />);

    await screen.findByText(/emergency_fund/);
    await user.click(screen.getByRole("button", { name: "settings.pip.delete" }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith("/api/pip/memory") && init?.method === "DELETE",
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({ id: 1 });
    });
  });

  it("shows only the active cloud provider for consent", async () => {
    const fetchMock = stub("openai");
    const user = userEvent.setup();
    renderWithQuery(<PipMemorySection />);

    expect(await screen.findByText("settings.pip.activeProvider")).toBeInTheDocument();
    expect(screen.queryByText("claude")).not.toBeInTheDocument();
    expect(screen.queryByText("gemini")).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox"));
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url, init]) => String(url).endsWith("/api/pip/consent") && init?.method === "PUT",
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        provider: "openai",
        scopes: ["minimized_facts", "tool_results"],
        granted: true,
      });
    });
  });

  it("says local Ollama needs no consent", async () => {
    stub("ollama");
    renderWithQuery(<PipMemorySection />);
    expect(await screen.findByText("settings.pip.localNoConsent")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
