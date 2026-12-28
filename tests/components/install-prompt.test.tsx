import { InstallAppCard } from "@/components/settings/install-app-card";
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

  it("does not repeat the iOS hint after navigating away without tapping it", () => {
    vi.useFakeTimers();
    stubEnvironment("Mozilla/5.0 (iPhone)");
    const first = render(<InstallPrompt />);
    act(() => vi.advanceTimersByTime(1300));
    expect(screen.getByText("pwa.iosTitle")).toBeVisible();
    first.unmount();
    render(<InstallPrompt />);
    act(() => vi.advanceTimersByTime(1300));
    expect(screen.queryByText("pwa.iosTitle")).toBeNull();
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

it("closes the Android banner when Settings uses the offer", () => {
  vi.useFakeTimers();
  stubEnvironment("Mozilla/5.0 (Linux; Android 15)");
  render(<InstallPrompt />);
  render(<InstallAppCard />);
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue(undefined),
  });
  act(() => void window.dispatchEvent(event));
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText("pwa.title")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "settings.general.installAction" }));
  expect(event.prompt).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("region", { name: "pwa.title" })).toBeNull();

  act(() => void window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole("button", { name: "settings.general.installAction" })).toBeVisible();
  expect(screen.queryByRole("region", { name: "pwa.title" })).toBeNull();
});

it("shows Android once across navigation and retains the latest manual offer", () => {
  vi.useFakeTimers();
  stubEnvironment("Mozilla/5.0 (Linux; Android 15)");
  const offer = () => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
    });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    return event;
  };
  const page = render(<InstallPrompt />);
  const first = offer();
  expect(screen.getByText("pwa.title")).toBeVisible();
  page.unmount();
  const nextPage = render(<InstallPrompt />);
  const latest = offer();
  expect(screen.queryByText("pwa.title")).toBeNull();
  expect(latest.prompt).not.toHaveBeenCalled();
  const settings = render(<InstallAppCard />);
  fireEvent.click(screen.getByRole("button", { name: "settings.general.installAction" }));
  expect(first.prompt).not.toHaveBeenCalled();
  expect(latest.prompt).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "settings.general.installAction" })).toBeNull();
  // Installation completes from the browser menu on a route without either component.
  const retained = offer();
  nextPage.unmount();
  settings.unmount();
  act(() => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  render(<InstallAppCard />);
  expect(screen.queryByText("settings.general.install")).toBeNull();
  expect(retained.prompt).not.toHaveBeenCalled();
  offer();
  expect(screen.queryByText("settings.general.install")).toBeNull();
});
