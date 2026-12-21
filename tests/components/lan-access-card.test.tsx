import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LanAccessCard } from "@/components/settings/lan-access-card";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const baseStatus = {
  enabled: false,
  lockEnabled: true,
  needsRestart: false,
  restartable: true,
  urls: ["http://192.168.1.20:41234"],
  platform: "linux",
};

describe("LanAccessCard", () => {
  it("explains Docker port publishing instead of showing unreachable container URLs or a dead toggle", async () => {
    stubFetch(() =>
      jsonResponse({
        ...baseStatus,
        installMode: "docker",
        enabled: true,
        needsRestart: false,
        restartable: false,
        urls: [],
      }),
    );
    const { container } = renderWithQuery(<LanAccessCard />);
    expect(await screen.findByText("settings.privacy.lanDockerBody")).toBeInTheDocument();
    expect(screen.getByText("settings.privacy.lanDockerOverride")).toBeInTheDocument();
    expect(screen.getByText("settings.privacy.lanDockerRemote")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByText("http://192.168.1.20:41234")).not.toBeInTheDocument();
    expect(screen.queryByText("settings.privacy.lanRestartNeeded")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await expectNoSeriousA11yViolations(container);
  });

  it("shows the switch, QR and restart state only when the launcher can rebind", async () => {
    stubFetch(() =>
      jsonResponse({
        ...baseStatus,
        enabled: true,
        installMode: "desktop",
        needsRestart: true,
      }),
    );
    renderWithQuery(<LanAccessCard />);
    expect(await screen.findByText("settings.privacy.lanRestartNeeded")).toBeInTheDocument();
    expect(screen.getByRole("switch")).toBeInTheDocument();
    expect(screen.getAllByText("http://192.168.1.20:41234").length).toBeGreaterThan(0);
  });

  it("maps docker_port_mapping and lock failures to localized copy", async () => {
    const cases: [string, string][] = [
      ["docker_port_mapping", "settings.privacy.lanDockerNotUsed"],
      ["lock_required", "settings.privacy.lanLockRequired"],
      ["remote_proxy_conflict", "settings.privacy.lanProxyConflict"],
      ["wrong", "settings.privacy.lockError_wrong"],
      ["wait", "settings.privacy.lockError_wait"],
      ["failed", "settings.privacy.lockError_failed"],
    ];
    for (const [error, key] of cases) {
      stubFetch((_input, init) =>
        init?.method === "POST"
          ? jsonResponse({ error }, 409)
          : jsonResponse({ ...baseStatus, installMode: "desktop" }),
      );
      const view = renderWithQuery(<LanAccessCard />);
      // Wait for the status query before interacting: the switch is disabled while loading.
      const secret = await screen.findByLabelText("settings.privacy.lockCurrent");
      await userEvent.type(secret, "1234");
      await userEvent.click(screen.getByRole("switch"));
      expect(await screen.findByText(key), error).toBeInTheDocument();
      view.unmount();
    }
  });
});
