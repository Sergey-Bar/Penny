import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SyncDevices } from "@/components/v3/sync-devices";
import { expectNoSeriousA11yViolations } from "./helpers";

interface Device {
  id: string;
  name: string;
  platform: string;
  keyId: string;
  createdAt: string;
  lastSeenAt: string | null;
  tokens: Array<{
    id: string;
    name: string;
    scopes: string[];
    expiresAt: string;
    lastUsedAt: string | null;
  }>;
}

const fetchJSON = vi.fn();

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => `v3Devices.${key}`,
  useLocale: () => "en",
}));
vi.mock("@/lib/api/core", () => ({
  fetchJSON: (...args: unknown[]) => fetchJSON(...args),
  jsonInit: (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }),
}));

const tablet: Device = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Tablet",
  platform: "android",
  keyId: "key-tablet",
  createdAt: "2026-12-16T10:00:00.000Z",
  lastSeenAt: null,
  tokens: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Tablet",
      scopes: ["sync:read", "sync:write"],
      expiresAt: "2027-01-15T10:00:00.000Z",
      lastUsedAt: null,
    },
  ],
};

describe("SyncDevices", () => {
  beforeEach(() => {
    fetchJSON.mockReset();
  });

  it("pairs a device, reveals the token once and refreshes the list", async () => {
    fetchJSON
      .mockResolvedValueOnce({
        deviceId: tablet.id,
        token: "pnd_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG",
        expiresAt: "2027-01-15T10:00:00.000Z",
      })
      .mockResolvedValueOnce({ devices: [tablet] });
    const { container } = render(<SyncDevices initial={[]} workspaceId="1" />);

    fireEvent.change(screen.getByLabelText("v3Devices.name"), {
      target: { value: "Tablet" },
    });
    fireEvent.click(screen.getByRole("button", { name: "v3Devices.create" }));

    expect(await screen.findByDisplayValue(/^pnd_/)).toBeInTheDocument();
    expect(fetchJSON).toHaveBeenNthCalledWith(
      1,
      "/api/v3/devices",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Tablet", platform: "ios" }),
        headers: { "content-type": "application/json", "x-workspace-id": "1" },
      }),
    );
    expect(await screen.findByText("Tablet")).toBeInTheDocument();
    await expectNoSeriousA11yViolations(container);
  });

  it("requires confirmation before revoking a device", async () => {
    fetchJSON.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce({ devices: [] });
    render(<SyncDevices initial={[tablet]} workspaceId="1" />);

    fireEvent.click(screen.getByRole("button", { name: "v3Devices.revoke" }));
    fireEvent.click(screen.getByRole("button", { name: "v3Devices.confirm" }));

    await waitFor(() =>
      expect(fetchJSON).toHaveBeenNthCalledWith(
        1,
        `/api/v3/devices/${tablet.id}`,
        expect.objectContaining({
          method: "DELETE",
          headers: { "x-workspace-id": "1" },
        }),
      ),
    );
    expect(await screen.findByText("v3Devices.empty")).toBeInTheDocument();
  });

  it("opens and confirms revocation from the keyboard without deleting early", async () => {
    fetchJSON.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce({ devices: [] });
    render(<SyncDevices initial={[tablet]} workspaceId="1" />);
    const user = userEvent.setup();

    const revoke = screen.getByRole("button", { name: "v3Devices.revoke" });
    revoke.focus();
    await user.keyboard("{Enter}");
    const confirm = screen.getByRole("button", { name: "v3Devices.confirm" });
    expect(confirm).toHaveFocus();
    expect(fetchJSON).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(fetchJSON).toHaveBeenNthCalledWith(
        1,
        `/api/v3/devices/${tablet.id}`,
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
  });

  it("renders the empty state", () => {
    render(<SyncDevices initial={[]} workspaceId="1" />);
    expect(screen.getByText("v3Devices.empty")).toBeInTheDocument();
  });
});
