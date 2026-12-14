import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PushSettings } from "@/components/settings/push-settings";
import { expectNoSeriousA11yViolations } from "./helpers";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `pushSettings.${key}`,
}));

describe("PushSettings", () => {
  it("explains an unsupported browser instead of offering a dead toggle", async () => {
    const { container } = render(<PushSettings />);
    expect(await screen.findByText("pushSettings.unsupported")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "pushSettings.enable" })).toBeDisabled();
    await expectNoSeriousA11yViolations(container);
  });
});
