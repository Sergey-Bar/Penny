import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InstallPrompt } from "@/components/pwa/install-prompt";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("does not repeat the hint across routes when storage writes fail", () => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("isSecureContext", false);
  const view = render(<InstallPrompt />);
  act(() => vi.advanceTimersByTime(1300));
  expect(screen.getByText("pwa.httpsTitle")).toBeVisible();
  view.unmount();
  render(<InstallPrompt />);
  act(() => vi.advanceTimersByTime(1300));
  expect(screen.queryByText("pwa.httpsTitle")).toBeNull();
});
