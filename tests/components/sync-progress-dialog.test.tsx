import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { SyncProgressDialog } from "@/components/dashboard/sync-progress-dialog";
import { expectNoSeriousA11yViolations } from "./helpers";

const baseProps = {
  open: true,
  stage: null,
  done: false,
  summary: null,
  onClose: vi.fn(),
};

function renderDialog(overrides: Partial<ComponentProps<typeof SyncProgressDialog>> = {}) {
  return render(<SyncProgressDialog {...baseProps} rows={[]} {...overrides} />);
}

describe("SyncProgressDialog", () => {
  it("renders nothing while closed", () => {
    renderDialog({ open: false });
    expect(screen.queryByText("syncDialog.titleSyncing")).not.toBeInTheDocument();
  });

  it("lists every planned provider before sync starts", () => {
    renderDialog({
      rows: ["openBanking", "hapoalim"].map((provider) => ({
        provider,
        status: "idle" as const,
        added: 0,
        updated: 0,
      })),
    });

    expect(screen.getByText("syncDialog.titleSyncing")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.descReaching")).toBeInTheDocument();
    expect(screen.getByText("Open Banking")).toBeInTheDocument();
    expect(screen.getAllByText("syncDialog.rowWaiting")).toHaveLength(2);
  });

  it("shows the done title, updated counts and the summary totals", () => {
    renderDialog({
      done: true,
      rows: [{ provider: "openBanking", status: "done", added: 2, updated: 1 }],
      summary: { added: 2, updated: 1, categorized: 3 },
    });

    expect(screen.getByText("syncDialog.titleDone")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.rowAddedUpdated")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getAllByText("syncDialog.statNew").length).toBeGreaterThan(0);
  });

  it("explains a failed provider instead of showing raw scraper text", () => {
    renderDialog({
      rows: [
        {
          provider: "openBanking",
          status: "error",
          added: 0,
          updated: 0,
          errorMessage: "invalid credentials",
        },
      ],
    });

    expect(screen.getByText("syncErrors.unknown")).toBeInTheDocument();
  });

  it("accepts a one-time code for a provider that is waiting for OTP", async () => {
    const user = userEvent.setup();
    const onSubmitOtp = vi.fn().mockResolvedValue(undefined);
    renderDialog({
      rows: [
        { provider: "openBanking", status: "awaiting-otp", added: 0, updated: 0, syncRunId: 7 },
      ],
      onSubmitOtp,
    });

    const code = screen.getByLabelText("syncDialog.otpLabel");
    await user.type(code, "12ab34");
    expect(code).toHaveValue("1234");

    await user.click(screen.getByRole("button", { name: "syncDialog.otpSubmit" }));

    expect(onSubmitOtp).toHaveBeenCalledWith(7, "1234");
    expect(code).toHaveValue("");
  });

  it("keeps the OTP submit disabled until the code has four digits", async () => {
    const user = userEvent.setup();
    renderDialog({
      rows: [
        { provider: "openBanking", status: "awaiting-otp", added: 0, updated: 0, syncRunId: 7 },
      ],
      onSubmitOtp: vi.fn(),
    });

    await user.type(screen.getByLabelText("syncDialog.otpLabel"), "123");
    expect(screen.getByRole("button", { name: "syncDialog.otpSubmit" })).toBeDisabled();
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderDialog({ onClose });

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalled();
  });

  it("maps every stage label and falls back to working", () => {
    for (const [stage, key] of [
      ["ollama-start", "syncDialog.stageOllamaStart"],
      ["categorizing", "syncDialog.stageCategorizing"],
      ["memory-hit", "syncDialog.stageMemoryHit"],
      ["other", "syncDialog.working"],
    ] as const) {
      const { unmount } = renderDialog({ stage });
      expect(screen.getByText(key)).toBeInTheDocument();
      unmount();
    }
  });

  it("shows the skipped title, warning copy and AI link", () => {
    renderDialog({ done: true, aiWarning: "no key" });
    expect(screen.getByText("syncDialog.titleSkipped")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.descSkipped")).toBeInTheDocument();
    expect(screen.getByText("no key")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "syncDialog.connectAi" })).toHaveAttribute(
      "href",
      "/settings/ai",
    );
  });

  it("renders manual 2FA, up-to-date, added-only, updated and failed-without-message rows", () => {
    renderDialog({
      rows: [
        { provider: "openBanking", status: "manual-2fa", added: 0, updated: 0 },
        { provider: "hapoalim", status: "done", added: 0, updated: 0 },
        { provider: "leumi", status: "done", added: 2, updated: 0 },
        { provider: "max", status: "done", added: 2, updated: 1 },
        { provider: "unknown", status: "error", added: 0, updated: 0 },
      ],
    });
    expect(screen.getByText("syncDialog.rowManual2fa")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.rowUpToDate")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.rowAdded")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.rowAddedUpdated")).toBeInTheDocument();
    expect(screen.getByText("syncDialog.rowFailed")).toBeInTheDocument();
    expect(screen.getByText("unknown")).toBeInTheDocument();
  });

  it("ignores an empty OTP and shows both error shapes", async () => {
    const user = userEvent.setup();
    const onSubmitOtp = vi.fn().mockRejectedValue(new Error("wrong code"));
    const { unmount } = renderDialog({
      rows: [
        { provider: "openBanking", status: "awaiting-otp", added: 0, updated: 0, syncRunId: 7 },
      ],
      onSubmitOtp,
    });
    const code = screen.getByLabelText("syncDialog.otpLabel");
    await user.click(screen.getByRole("button", { name: "syncDialog.otpSubmit" }));
    expect(onSubmitOtp).not.toHaveBeenCalled();

    await user.type(code, "1234");
    await user.click(screen.getByRole("button", { name: "syncDialog.otpSubmit" }));
    expect(await screen.findByText("wrong code")).toBeInTheDocument();
    unmount();

    const onSubmitOtpString = vi.fn().mockRejectedValue("offline");
    renderDialog({
      rows: [
        { provider: "openBanking", status: "awaiting-otp", added: 0, updated: 0, syncRunId: 7 },
      ],
      onSubmitOtp: onSubmitOtpString,
    });
    await user.type(screen.getByLabelText("syncDialog.otpLabel"), "1234");
    await user.click(screen.getByRole("button", { name: "syncDialog.otpSubmit" }));
    expect(await screen.findByText("syncDialog.otpSubmitFailed")).toBeInTheDocument();
  });

  it("has no serious or critical axe violations", async () => {
    const { container } = renderDialog({
      done: true,
      rows: [{ provider: "openBanking", status: "done", added: 2, updated: 1 }],
      summary: { added: 2, updated: 1, categorized: 3 },
    });
    await expectNoSeriousA11yViolations(container.ownerDocument.body);
  });
});
