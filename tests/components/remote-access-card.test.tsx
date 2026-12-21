import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { RemoteAccessCard } from "@/components/settings/remote-access-card";
import type { RemoteAccessStatus } from "@/lib/remote-access";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const proxyStatus: RemoteAccessStatus = {
  mode: "proxy",
  host: "penny.tailnet.ts.net",
  lockEnabled: true,
  accessConfigured: true,
  teamDomain: null,
  aud: null,
  users: ["owner@example.com"],
  identity: "tailscale",
  source: "file",
  updatedAt: "2026-12-01T09:00:00.000Z",
};

describe("RemoteAccessCard", () => {
  it("shows a Tailscale proxy configuration and saves the typed allowlist", async () => {
    const fetchMock = stubFetch((_input, init) =>
      jsonResponse(init?.method === "PUT" ? proxyStatus : proxyStatus),
    );
    renderWithQuery(<RemoteAccessCard />);

    expect(await screen.findByText("remoteAccess.title")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "remoteAccess.modeProxy" })).toBeInTheDocument();
    const users = screen.getByLabelText("remoteAccess.users");
    expect(users).toHaveValue("owner@example.com");

    await userEvent.clear(users);
    await userEvent.type(users, "Owner@Example.com, partner@example.com");
    await userEvent.click(screen.getByRole("button", { name: "remoteAccess.save" }));

    const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(put).toBeTruthy();
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({
      mode: "proxy",
      host: "penny.tailnet.ts.net",
      users: ["Owner@Example.com", "partner@example.com"],
    });
    expect(await screen.findByText("remoteAccess.saved")).toBeInTheDocument();
  });

  it("has no serious or critical axe violations", async () => {
    stubFetch(() => jsonResponse(proxyStatus));
    const { container } = renderWithQuery(<RemoteAccessCard />);
    await screen.findByText("remoteAccess.title");
    await expectNoSeriousA11yViolations(container);
  });

  it("maps every server error code to localized, actionable copy on save", async () => {
    const codes: [string, string][] = [
      ["lock_required", "remoteAccess.lockRequired"],
      ["lan_enabled", "remoteAccess.errorLanEnabled"],
      ["host_required", "remoteAccess.errorHostRequired"],
      ["users_required", "remoteAccess.usersRequired"],
      ["local_host", "remoteAccess.errorLocalHost"],
      ["bad_mode", "remoteAccess.errorBadMode"],
      ["remote_proxy_conflict", "remoteAccess.errorProxyConflict"],
      ["wrong", "remoteAccess.errorLock_wrong"],
      ["wait", "remoteAccess.errorLock_wait"],
      ["something_else", "remoteAccess.errorFailed"],
    ];
    for (const [code, copyKey] of codes) {
      stubFetch((_input, init) => {
        if (init?.method === "PUT") return jsonResponse({ error: code, code }, 409);
        return jsonResponse({ ...proxyStatus, mode: "off", lockEnabled: true });
      });
      const view = renderWithQuery(<RemoteAccessCard />);
      await screen.findByText("remoteAccess.title");
      await userEvent.selectOptions(screen.getByLabelText("remoteAccess.mode"), "proxy");
      const host = screen.getByLabelText("remoteAccess.host");
      await userEvent.clear(host);
      await userEvent.type(host, "penny.tailnet.ts.net");
      await userEvent.type(screen.getByLabelText("remoteAccess.users"), ", owner@example.com");
      const secret = screen.queryByLabelText("settings.privacy.lockCurrent");
      if (secret) await userEvent.type(secret, "1234");
      await userEvent.click(screen.getByRole("button", { name: "remoteAccess.save" }));
      expect(await screen.findByText(copyKey), code).toBeInTheDocument();
      view.unmount();
    }
  });

  it("surfaces the real DELETE failure instead of always claiming the lock is required", async () => {
    stubFetch((_input, init) => {
      if (init?.method === "DELETE")
        return jsonResponse({ error: "lan_enabled", code: "lan_enabled" }, 409);
      return jsonResponse(proxyStatus);
    });
    renderWithQuery(<RemoteAccessCard />);
    await screen.findByText("remoteAccess.title");
    await userEvent.click(screen.getByRole("button", { name: "remoteAccess.disable" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("remoteAccess.errorLanEnabled");
    expect(alert).not.toHaveTextContent("remoteAccess.lockRequired");
  });

  it("disables Save while the app lock is off and a remote mode is selected", async () => {
    stubFetch(() => jsonResponse({ ...proxyStatus, mode: "off", lockEnabled: false }));
    renderWithQuery(<RemoteAccessCard />);
    await screen.findByText("remoteAccess.title");
    await userEvent.selectOptions(screen.getByLabelText("remoteAccess.mode"), "proxy");
    expect(screen.getByRole("button", { name: "remoteAccess.save" })).toBeDisabled();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  });
});
