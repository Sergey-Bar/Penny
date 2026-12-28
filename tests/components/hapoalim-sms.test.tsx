import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { GlobalOtpDialog } from "@/components/layout/global-otp-dialog";
import { SyncProgressDialog } from "@/components/dashboard/sync-progress-dialog";
import { testBankConnection } from "@/lib/api/onboarding";
import { startSync } from "@/lib/api/sync";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

describe("Hapoalim verification", () => {
  it("uses the initiating tab, prompts above sync progress, clears the previous code and supports cancel", async () => {
    const user = userEvent.setup();
    const tabs = new Set<string | null>();
    const answers: unknown[] = [];
    let setupBody: unknown;
    stubFetch((url, init) => {
      tabs.add(new Headers(init?.headers).get("x-penny-otp-tab"));
      if (String(url) === "/api/setup/bank/test") {
        setupBody = JSON.parse(String(init?.body));
        return jsonResponse({ success: true });
      }
      if (String(url) === "/api/sync") return new Response(null, { status: 204 });
      if (init?.method === "POST") {
        answers.push(JSON.parse(String(init.body)));
        return jsonResponse({ success: true });
      }
      const step = answers.length + 1;
      return jsonResponse({
        pending: [],
        hapoalimEnabled: true,
        hapoalim: step > 2 ? undefined : { step, id: "request-" + step },
      });
    });
    await testBankConnection("hapoalim", { requiresManualTwoFactor: true });
    expect(setupBody).toEqual({ provider: "hapoalim", requiresManualTwoFactor: true });
    startSync(1, vi.fn());
    renderWithQuery(
      <>
        <SyncProgressDialog
          open
          rows={[{ provider: "hapoalim", status: "running", added: 0, updated: 0 }]}
          stage={null}
          done={false}
          summary={null}
          onClose={vi.fn()}
        />
        <GlobalOtpDialog />
      </>,
    );
    await screen.findByText("otpDialog.hapoalim");
    const input = screen.getByLabelText("otpDialog.placeholder");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("maxlength", "8");
    await user.type(input, "001");
    expect(screen.getByText("otpDialog.submit")).toBeDisabled();
    await user.type(input, "234{Enter}");
    await screen.findByText("otpDialog.hapoalimNext");
    const next = screen.getByLabelText("otpDialog.placeholder");
    expect(next).toHaveValue("");
    await user.type(next, "009876");
    await user.click(screen.getByText("common.cancel"));
    await waitFor(() => expect(screen.queryByLabelText("otpDialog.placeholder")).toBeNull());
    expect(answers).toEqual([
      { challengeId: "request-1", code: "001234" },
      { challengeId: "request-2", cancel: true },
    ]);
    expect([...tabs]).toEqual([expect.stringMatching(/^[a-f0-9]{32}$/)]);
  });
  it("preserves the existing syncRunId flow for other providers", async () => {
    const user = userEvent.setup();
    let answer: unknown;
    stubFetch((_, init) => {
      if (init?.method === "POST") answer = JSON.parse(String(init.body));
      return jsonResponse({ pending: answer ? [] : [{ syncRunId: 3, provider: "oneZero" }] });
    });
    renderWithQuery(<GlobalOtpDialog />);
    await user.type(await screen.findByLabelText("otpDialog.placeholder"), "123456{Enter}");
    await waitFor(() => expect(answer).toEqual({ syncRunId: 3, code: "123456" }));
  });
});
