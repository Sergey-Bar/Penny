import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const passkey = vi.hoisted(() => ({ support: vi.fn(), register: vi.fn() }));
vi.mock("@/lib/passkey-client", () => ({
  passkeySupport: passkey.support,
  registerPasskey: passkey.register,
}));

import { AppLockCard } from "@/components/settings/app-lock-card";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const key = (id: string) => ({ id, rpID: "penny.local", createdAt: 1_700_000_000_000 });

function setup(
  options: {
    enabled?: boolean;
    passkeys?: ReturnType<typeof key>[];
    support?: string;
    post?: (body: Record<string, unknown>) => Response;
  } = {},
) {
  passkey.support.mockResolvedValue(options.support ?? "ok");
  const post = options.post ?? (() => jsonResponse({ ok: true, recoveryCode: "CODE" }));
  return stubFetch((input, init) => {
    if (String(input) === "/api/lock" && init?.method === "POST")
      return post(JSON.parse(String(init.body)) as Record<string, unknown>);
    if (String(input) === "/api/lock")
      return jsonResponse({
        enabled: options.enabled ?? true,
        idleMinutes: 15,
        passkeys: options.passkeys ?? [],
      });
    return jsonResponse({});
  });
}

beforeEach(() => {
  passkey.support.mockReset();
  passkey.register.mockReset().mockResolvedValue(undefined);
});

describe("AppLockCard enabled branches", () => {
  it("changes, disables and rotates recovery with the current secret", async () => {
    const fetch = setup();
    const user = userEvent.setup();
    renderWithQuery(<AppLockCard />);
    await screen.findByText("settings.privacy.lockTitle");
    expect(await screen.findByText("settings.privacy.statusOn")).toBeInTheDocument();

    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "old");
    await user.type(screen.getByLabelText("settings.privacy.lockNew"), "new-secret");
    const save = screen.getByRole("button", { name: "settings.privacy.lockSave" });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([, init]) =>
            init?.method === "POST" &&
            JSON.parse(String(init.body)).action === "change" &&
            JSON.parse(String(init.body)).secret === "new-secret",
        ),
      ).toBe(true),
    );

    // A successful change clears the current secret in the form; enter it again for the next action.
    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "new-secret");
    await user.click(screen.getByRole("button", { name: "settings.privacy.lockDisable" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([, init]) =>
            init?.method === "POST" && JSON.parse(String(init.body)).action === "disable",
        ),
      ).toBe(true),
    );

    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "new-secret");
    await user.click(screen.getByRole("button", { name: "settings.privacy.recoveryNew" }));
    expect(await screen.findByTestId("recovery-code")).toHaveTextContent("CODE");
  });

  it("adds and removes a passkey", async () => {
    const fetch = setup({ passkeys: [key("k1")] });
    const user = userEvent.setup();
    renderWithQuery(<AppLockCard />);
    await screen.findByLabelText("settings.privacy.lockCurrent");
    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "secret");

    await user.click(screen.getByRole("button", { name: "settings.privacy.passkeyAdd" }));
    expect(passkey.register).toHaveBeenCalledWith("secret");

    // Adding a passkey clears the current secret; enter it again before removing one.
    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "secret");
    await user.click(screen.getByRole("button", { name: "settings.privacy.passkeyRemove" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([, init]) =>
            init?.method === "POST" &&
            JSON.parse(String(init.body)).action === "passkey-remove" &&
            JSON.parse(String(init.body)).id === "k1",
        ),
      ).toBe(true),
    );
  });

  it("translates a known error and falls back for an unknown one", async () => {
    const user = userEvent.setup();
    setup({ enabled: false, post: () => jsonResponse({ error: "wrong" }, 400) });
    const first = renderWithQuery(<AppLockCard />);
    await screen.findByText("settings.privacy.lockTitle");
    await user.type(screen.getByLabelText("settings.privacy.lockSecret"), "secret");
    await user.click(screen.getByRole("button", { name: "settings.privacy.lockEnable" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("settings.privacy.lockError_wrong");
    first.unmount();

    setup({ enabled: false, post: () => jsonResponse({ error: "mystery" }, 400) });
    renderWithQuery(<AppLockCard />);
    await screen.findByText("settings.privacy.lockTitle");
    await user.type(screen.getByLabelText("settings.privacy.lockSecret"), "secret");
    await user.click(screen.getByRole("button", { name: "settings.privacy.lockEnable" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("settings.privacy.lockError_failed");
  });

  it("maps a dismissed passkey prompt to cancelled and hides add when unsupported", async () => {
    const user = userEvent.setup();
    setup();
    passkey.register.mockRejectedValue(
      Object.assign(new Error("dismissed"), { name: "NotAllowedError" }),
    );
    const first = renderWithQuery(<AppLockCard />);
    await screen.findByLabelText("settings.privacy.lockCurrent");
    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "secret");
    await user.click(screen.getByRole("button", { name: "settings.privacy.passkeyAdd" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "settings.privacy.lockError_cancelled",
    );
    first.unmount();

    setup({ support: "unsupported" });
    renderWithQuery(<AppLockCard />);
    await screen.findByText("settings.privacy.lockTitle");
    expect(
      await screen.findByText("settings.privacy.passkeyUnavailable_unsupported"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "settings.privacy.passkeyAdd" }),
    ).not.toBeInTheDocument();
  });
});
