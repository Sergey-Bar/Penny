import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ReleasesSettingsPage from "@/app/settings/releases/page";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

function stubReleaseCenter(update: unknown, enabled = true) {
  return stubFetch((input) => {
    const url = String(input);
    if (url.includes("/api/health")) return jsonResponse({ version: "2.0.0" });
    if (url.includes("/api/update")) return jsonResponse({ update, enabled });
    return jsonResponse({ error: "not found" }, 404);
  });
}

describe("release center", () => {
  it("shows the installed version, the latest release and the update state", async () => {
    stubReleaseCenter({
      current: "2.0.0",
      latest: "2.1.0",
      url: "https://example.test/releases/v2.1.0",
      install: "docker",
    });
    const { container } = renderWithQuery(<ReleasesSettingsPage />);

    expect(await screen.findByText("v2.0.0")).toBeInTheDocument();
    expect(await screen.findByText("v2.1.0")).toBeInTheDocument();
    expect(screen.getByText("settings.releases.available")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /settings\.releases\.openRelease/ })).toHaveAttribute(
      "href",
      "https://example.test/releases/v2.1.0",
    );
    await expectNoSeriousA11yViolations(container);
  });

  it("says update checks are off when the update check is disabled", async () => {
    stubReleaseCenter(null, false);
    const { client } = renderWithQuery(<ReleasesSettingsPage />);

    await waitFor(() =>
      expect(client.getQueryState(["update", "releases"])?.status).toBe("success"),
    );
    expect(screen.getByText("settings.releases.disabled")).toBeInTheDocument();
    expect(screen.getByText("settings.releases.upgrade")).toBeInTheDocument();
  });

  it("saves the opt-in beta channel", async () => {
    const fetchMock = stubFetch((input, init) => {
      const url = String(input);
      if (url.includes("/api/health")) return jsonResponse({ version: "2.0.0" });
      if (url.includes("/api/update") && init?.method === "PATCH")
        return jsonResponse({ enabled: true, channel: "beta" });
      if (url.includes("/api/update"))
        return jsonResponse({ update: null, enabled: true, channel: "stable" });
      return jsonResponse({ error: "not found" }, 404);
    });
    const { client } = renderWithQuery(<ReleasesSettingsPage />);

    await waitFor(() =>
      expect(client.getQueryState(["update", "releases"])?.status).toBe("success"),
    );
    fireEvent.click(screen.getByRole("button", { name: "settings.releases.beta" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/update"),
        expect.objectContaining({ method: "PATCH", body: JSON.stringify({ channel: "beta" }) }),
      ),
    );
  });

  it("does not crash or claim an update when the update payload is malformed", async () => {
    stubReleaseCenter({ latest: "not-a-version" });
    const { client } = renderWithQuery(<ReleasesSettingsPage />);

    await waitFor(() =>
      expect(client.getQueryState(["update", "releases"])?.status).toBe("success"),
    );
    expect(screen.getByText("settings.releases.upToDate")).toBeInTheDocument();
    expect(screen.queryByText("settings.releases.available")).not.toBeInTheDocument();
  });

  it("shows a retryable status when the update endpoint fails", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url.includes("/api/health")) return jsonResponse({ version: "2.0.0" });
      return jsonResponse({ error: "boom" }, 500);
    });
    const { client } = renderWithQuery(<ReleasesSettingsPage />);

    await waitFor(() => expect(client.getQueryState(["update", "releases"])?.status).toBe("error"));
    expect(screen.getByText("settings.releases.checkFailed")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /settings\.releases\.checkNow/ }),
    ).toBeInTheDocument();
  });
});
