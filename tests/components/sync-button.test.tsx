import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ startSync: vi.fn(), submitSyncOtp: vi.fn() }));
const sonner = vi.hoisted(() => ({ warning: vi.fn(), error: vi.fn(), success: vi.fn() }));
vi.mock("@/lib/api", () => ({ startSync: api.startSync, submitSyncOtp: api.submitSyncOtp }));
vi.mock("next-intl", async (load) => {
  const intl = await load<typeof import("next-intl")>();
  return {
    ...intl,
    useTranslations: (ns: string) => {
      const t = intl.useTranslations(ns);
      return (key: string, values?: Record<string, number>) =>
        key === "rowAddedUpdated" ? `+${values?.added} / ${values?.updated}` : t(key);
    },
  };
});
vi.mock("sonner", () => ({ toast: sonner }));

import { SyncButton } from "@/components/dashboard/sync-button";
import { renderWithQuery } from "./helpers";

describe("SyncButton", () => {
  async function startPair() {
    let send!: (event: { type: string; data: Record<string, unknown> }) => void;
    api.startSync.mockImplementationOnce((_id, callback) => {
      send = callback;
      return { cancel: vi.fn() };
    });
    renderWithQuery(<SyncButton onComplete={() => {}} />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "dashboard.syncAndCategorize" }));
    const emit = (type: string, data: Record<string, unknown>) =>
      act(() => send({ type, data: { provider: "cal", ...data } }));
    emit("plan", { providers: ["cal", "cal"] });
    return emit;
  }

  it("keeps both results when two logins share a provider", async () => {
    const emit = await startPair();
    emit("provider-start", { credentialId: 8, index: 0, label: "Home" });
    emit("provider-done", { credentialId: 8, ok: true, added: 1, updated: 12 });
    emit("provider-start", { credentialId: 9, index: 1, label: "עבודה" });
    emit("provider-done", { credentialId: 9, ok: true, added: 3, updated: 45 });
    emit("complete", { added: 4, updated: 57, categorized: 0 });
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("עבודה")).toBeInTheDocument();
    expect(screen.getByText("+1 / 12")).toBeInTheDocument();
    expect(screen.getByText("+3 / 45")).toBeInTheDocument();
  });

  it("matches results by credential even with identical labels and reversed completion", async () => {
    const emit = await startPair();
    emit("provider-start", { credentialId: 8, index: 0, label: "Shared" });
    emit("provider-start", { credentialId: 9, index: 1, label: "Shared" });
    emit("provider-done", { credentialId: 9, ok: false, errorMessage: "unknown" });
    emit("provider-done", { credentialId: 8, ok: true, added: 2, updated: 7 });
    expect(screen.getAllByText("Shared")).toHaveLength(2);
    expect(
      screen.getByText("+2 / 7").compareDocumentPosition(screen.getByText("syncErrors.unknown")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the first result during an OTP challenge on the second legacy row", async () => {
    const emit = await startPair();
    emit("provider-start", {});
    emit("provider-done", { ok: true, added: 0, updated: 13 });
    emit("provider-start", {});
    emit("provider-2fa-needed", { syncRunId: 77 });
    expect(screen.getByText("+0 / 13")).toBeInTheDocument();
    expect(screen.getByLabelText("syncDialog.otpLabel")).toBeInTheDocument();
    emit("provider-2fa-submitted", { syncRunId: 77 });
    emit("provider-done", { ok: true, added: 0, updated: 8 });
    expect(screen.getByText("+0 / 13")).toBeInTheDocument();
    expect(screen.getByText("+0 / 8")).toBeInTheDocument();
  });

  it("shows the provider warning from provider-done as a toast", async () => {
    let onEvent: ((event: { type: string; data: Record<string, unknown> }) => void) | undefined;
    api.startSync.mockImplementation((_id, callback) => {
      onEvent = callback;
      return { cancel: vi.fn() };
    });
    const user = userEvent.setup();
    renderWithQuery(<SyncButton onComplete={() => {}} />);

    await user.click(screen.getByRole("button", { name: "dashboard.syncAndCategorize" }));
    onEvent?.({
      type: "provider-done",
      data: {
        provider: "moneytor",
        ok: true,
        added: 2,
        updated: 0,
        warning: "Moneytor history was truncated at the page limit; run the sync again later.",
      },
    });

    expect(sonner.warning).toHaveBeenCalledWith(
      "dashboard.providerWarning",
      expect.objectContaining({
        description: "Moneytor history was truncated at the page limit; run the sync again later.",
      }),
    );
  });
});
