import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InstallPrompt } from "@/components/pwa/install-prompt";

function stubEnvironment(userAgent: string) {
  Object.defineProperty(window.navigator, "userAgent", { value: userAgent, configurable: true });
  Object.defineProperty(window, "matchMedia", {
    value: () => ({
      matches: false,
      media: "",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
    configurable: true,
  });
}

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("InstallPrompt", () => {
  it("shows the iOS Share instruction and remembers a dismissal", async () => {
    vi.useFakeTimers();
    stubEnvironment("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    const view = render(<InstallPrompt />);
    act(() => vi.advanceTimersByTime(1300));

    expect(screen.getByText("pwa.iosTitle")).toBeInTheDocument();
    expect(screen.getByText("pwa.iosBody")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "pwa.gotIt" }));
    expect(window.localStorage.getItem("penny.pwa.install.dismissed")).toBe("1");
    expect(view.queryByText("pwa.iosTitle")).not.toBeInTheDocument();
  });

  it("does not show in standalone mode", () => {
    stubEnvironment("Mozilla/5.0 (Linux; Android 15)");
    Object.defineProperty(window, "matchMedia", {
      value: () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
      configurable: true,
    });
    render(<InstallPrompt />);
    expect(screen.queryByText("pwa.title")).not.toBeInTheDocument();
  });

  it("keeps Chrome's own banner away after a dismissal", () => {
    stubEnvironment("Mozilla/5.0 (Linux; Android 15)");
    window.localStorage.setItem("penny.pwa.install.dismissed", "1");
    render(<InstallPrompt />);
    const event = new Event("beforeinstallprompt", { cancelable: true });
    act(() => void window.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(screen.queryByText("pwa.title")).not.toBeInTheDocument();
  });
});
