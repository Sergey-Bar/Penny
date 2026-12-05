import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { AutoBackupCard } from "@/components/settings/auto-backup-card";
import type { AutoBackupConfig } from "@/lib/api";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

const baseConfig = (overrides: Partial<AutoBackupConfig> = {}): AutoBackupConfig => ({
  enabled: false,
  frequency: "daily",
  dir: "/backups",
  defaultDir: "/backups",
  hasPassphrase: true,
  lastAt: null,
  lastFile: null,
  status: null,
  error: null,
  errorAt: null,
  ...overrides,
});

interface AutoOptions {
  config?: AutoBackupConfig;
  locked?: boolean;
  gate?: Promise<Response>;
  onPatch?: (body: Record<string, unknown>) => Response | Promise<Response>;
  onAction?: (body: { action: string }) => Response | Promise<Response>;
}

function applyPatch(config: AutoBackupConfig, body: Record<string, unknown>): AutoBackupConfig {
  const next = { ...config };
  if (typeof body.enabled === "boolean") next.enabled = body.enabled;
  if (body.frequency === "weekly" || body.frequency === "daily") next.frequency = body.frequency;
  if (typeof body.dir === "string") next.dir = body.dir;
  if (typeof body.passphrase === "string") next.hasPassphrase = true;
  return next;
}

function autoFetch(options: AutoOptions = {}) {
  const config = options.config ?? baseConfig();
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/lock")
      return jsonResponse({
        enabled: options.locked ?? false,
        idleMinutes: 15,
        passkeys: [],
      });
    if (url === "/api/backup/auto" && method === "GET") return options.gate ?? jsonResponse(config);
    if (url === "/api/backup/auto" && method === "PATCH") {
      const body = JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>;
      return options.onPatch?.(body) ?? jsonResponse(applyPatch(config, body));
    }
    if (url === "/api/backup/auto" && method === "POST") {
      const body = JSON.parse(String((init as RequestInit).body)) as { action: string };
      return options.onAction?.(body) ?? jsonResponse(config);
    }
    return jsonResponse({});
  });
}

function patchBodies(fetchMock: ReturnType<typeof autoFetch>) {
  return fetchMock.mock.calls
    .filter(
      ([input, init]) =>
        String(input) === "/api/backup/auto" &&
        (init as RequestInit | undefined)?.method === "PATCH",
    )
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

function actionBodies(fetchMock: ReturnType<typeof autoFetch>) {
  return fetchMock.mock.calls
    .filter(
      ([input, init]) =>
        String(input) === "/api/backup/auto" &&
        (init as RequestInit | undefined)?.method === "POST",
    )
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.lang = "";
});

describe("AutoBackupCard", () => {
  it("renders a loading state while the configuration is loading", async () => {
    const gate = deferred<Response>();
    autoFetch({ gate: gate.promise });
    renderWithQuery(<AutoBackupCard />);

    expect(screen.getByText("settings.data.autoLoading")).toBeInTheDocument();
    gate.resolve(jsonResponse(baseConfig()));
    expect(await screen.findByLabelText("settings.data.autoFolder")).toBeInTheDocument();
    expect(screen.queryByText("settings.data.autoLoading")).not.toBeInTheDocument();
  });

  it("saves a passphrase, then enables backups and switches the frequency", async () => {
    const fetchMock = autoFetch({ config: baseConfig({ hasPassphrase: false }) });
    const success = vi.spyOn(toast, "success").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<AutoBackupCard />);

    expect(await screen.findByText("settings.data.autoNever")).toBeInTheDocument();
    expect(screen.getByText("settings.data.autoPass")).toBeInTheDocument();
    const toggle = screen.getByRole("switch", { name: "settings.data.autoEnable" });
    expect(toggle).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "settings.data.autoRun" })).toBeDisabled();

    const passphrase = screen.getByLabelText("settings.data.autoPass");
    const save = screen.getByRole("button", { name: "settings.data.autoPassSave" });
    expect(save).toBeDisabled();
    await user.type(passphrase, "long-enough");
    expect(save).toBeEnabled();
    await user.click(save);

    await waitFor(() =>
      expect(patchBodies(fetchMock)).toContainEqual({
        passphrase: "long-enough",
        secret: "",
      }),
    );
    await waitFor(() => expect(passphrase).toHaveValue(""));
    expect(success).toHaveBeenCalledWith("settings.data.autoPassSaved");
    expect(screen.getByText("settings.data.autoPassChange")).toBeInTheDocument();
    expect(toggle).toBeEnabled();

    await user.click(toggle);
    await waitFor(() => expect(patchBodies(fetchMock)).toContainEqual({ enabled: true }));

    await user.click(screen.getByRole("radio", { name: "settings.data.autoWeekly" }));
    await waitFor(() => expect(patchBodies(fetchMock)).toContainEqual({ frequency: "weekly" }));
  });

  it("shows the last run and reports ok, locked, error and failed runs", async () => {
    const config = baseConfig({ lastAt: "2026-12-01T10:00:00.000Z" });
    let response: () => Response = () => jsonResponse({ ...config, status: "ok" });
    const fetchMock = autoFetch({ config, onAction: () => response() });
    const success = vi.spyOn(toast, "success").mockImplementation(() => "id");
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<AutoBackupCard />);

    expect(await screen.findByText("settings.data.autoLast")).toBeInTheDocument();
    const run = screen.getByRole("button", { name: "settings.data.autoRun" });
    expect(run).toBeEnabled();

    await user.click(run);
    await waitFor(() => expect(success).toHaveBeenCalledWith("settings.data.autoDone"));
    expect(actionBodies(fetchMock)).toContainEqual({ action: "run" });

    response = () => jsonResponse({ ...config, status: "locked" });
    await waitFor(() => expect(run).toBeEnabled());
    await user.click(run);
    await waitFor(() => expect(error).toHaveBeenLastCalledWith("settings.data.autoLocked"));
    expect(await screen.findByText("settings.data.autoLocked")).toBeInTheDocument();

    response = () => jsonResponse({ ...config, status: "error" });
    await waitFor(() => expect(run).toBeEnabled());
    await user.click(run);
    await waitFor(() => expect(error).toHaveBeenLastCalledWith("settings.data.autoFailed"));
    expect(await screen.findByRole("alert")).toHaveTextContent("settings.data.autoError");

    response = () => jsonResponse({ error: "failed" }, 500);
    await waitFor(() => expect(run).toBeEnabled());
    await user.click(run);
    await waitFor(() => expect(error).toHaveBeenLastCalledWith("settings.data.autoFailed"));
  });

  it("requires the lock secret before saving a passphrase or folder while locked", async () => {
    const fetchMock = autoFetch({
      locked: true,
      config: baseConfig({ hasPassphrase: true, dir: "/old" }),
    });
    const user = userEvent.setup();
    renderWithQuery(<AutoBackupCard />);

    expect(await screen.findByText("settings.data.autoPassChange")).toBeInTheDocument();
    const passphrase = screen.getByLabelText("settings.data.autoPassChange");
    const save = screen.getByRole("button", { name: "settings.data.autoPassSave" });
    await user.type(passphrase, "long-enough");
    expect(save).toBeDisabled();

    const secret = screen.getByLabelText("settings.data.autoLockSecret");
    await user.type(secret, "lock-secret");
    expect(save).toBeEnabled();
    await user.click(save);
    await waitFor(() =>
      expect(patchBodies(fetchMock)).toContainEqual({
        passphrase: "long-enough",
        secret: "lock-secret",
      }),
    );

    const dir = screen.getByLabelText("settings.data.autoFolder");
    await user.clear(dir);
    await user.type(dir, "/new");
    await user.tab();
    await waitFor(() =>
      expect(patchBodies(fetchMock)).toContainEqual({ dir: "/new", secret: "lock-secret" }),
    );
  });

  it("saves a folder only after blur and only when it changed", async () => {
    const fetchMock = autoFetch({ config: baseConfig({ dir: "/old" }) });
    const user = userEvent.setup();
    renderWithQuery(<AutoBackupCard />);

    const dir = await screen.findByLabelText("settings.data.autoFolder");
    await user.click(dir);
    await user.tab();
    expect(patchBodies(fetchMock)).toHaveLength(0);

    await user.clear(dir);
    await user.type(dir, "/old");
    await user.tab();
    expect(patchBodies(fetchMock)).toHaveLength(0);

    await user.clear(dir);
    await user.type(dir, "/new");
    await user.tab();
    await waitFor(() => expect(patchBodies(fetchMock)).toContainEqual({ dir: "/new", secret: "" }));
  });

  it("maps lock, weak passphrase, missing passphrase, bad path and generic update errors", async () => {
    let failure: (() => Response | Promise<Response>) | null = null;
    const fetchMock = autoFetch({
      config: baseConfig({ hasPassphrase: false }),
      onPatch: () => failure?.() ?? jsonResponse(baseConfig()),
    });
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    // friendlyError keeps an English server message only when the document language is English.
    document.documentElement.lang = "en";
    renderWithQuery(<AutoBackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.autoPass");
    await user.type(passphrase, "long-enough");
    const save = screen.getByRole("button", { name: "settings.data.autoPassSave" });
    const cases: Array<[() => Response | Promise<Response>, string]> = [
      [() => jsonResponse({ error: "wrong" }, 401), "settings.privacy.lockError_wrong"],
      [() => jsonResponse({ error: "wait" }, 429), "settings.privacy.lockError_wait"],
      [() => jsonResponse({ error: "Passphrase is too weak" }, 400), "settings.data.autoWeak"],
      [() => jsonResponse({ error: "noPassphrase" }, 400), "settings.data.autoNeedPass"],
      [
        () => jsonResponse({ error: "The folder must be an absolute path" }, 400),
        "settings.data.autoBadPath",
      ],
      [() => jsonResponse({ error: "Something else" }, 400), "settings.data.autoFailed"],
      [() => Promise.reject(new Error("offline")), "settings.data.autoFailed"],
    ];

    for (const [nextFailure, message] of cases) {
      failure = nextFailure;
      await waitFor(() => expect(save).toBeEnabled());
      await user.click(save);
      await waitFor(() => expect(error).toHaveBeenLastCalledWith(message));
    }
    expect(patchBodies(fetchMock)).toHaveLength(cases.length);
  });

  it("reports run and open failures and still opens a folder on success", async () => {
    let response: (body: { action: string }) => Response = () =>
      jsonResponse(baseConfig({ hasPassphrase: true }));
    const fetchMock = autoFetch({
      config: baseConfig({ hasPassphrase: true }),
      onAction: (body) => response(body),
    });
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<AutoBackupCard />);

    const run = await screen.findByRole("button", { name: "settings.data.autoRun" });
    const open = screen.getByRole("button", { name: "settings.data.autoOpen" });

    response = () => jsonResponse({ error: "failed" }, 500);
    await user.click(run);
    await waitFor(() => expect(error).toHaveBeenLastCalledWith("settings.data.autoFailed"));

    await user.click(open);
    await waitFor(() => expect(error).toHaveBeenLastCalledWith("settings.data.autoFailed"));

    response = () => jsonResponse(baseConfig({ hasPassphrase: true }));
    await user.click(open);
    await waitFor(() => expect(actionBodies(fetchMock)).toContainEqual({ action: "open" }));
    expect(actionBodies(fetchMock)).toContainEqual({ action: "run" });
  });

  it("shows an error with retry when the settings cannot be loaded", async () => {
    const user = userEvent.setup();
    let fail = true;
    const fetch = stubFetch((input, init) => {
      const url = String(input);
      if (url === "/api/lock")
        return jsonResponse({ enabled: false, idleMinutes: 15, passkeys: [] });
      if (url === "/api/backup/auto" && (init?.method ?? "GET") === "GET")
        return fail ? jsonResponse({ message: "offline" }, 500) : jsonResponse(baseConfig());
      return jsonResponse({});
    });
    renderWithQuery(<AutoBackupCard />);

    expect(await screen.findByRole("alert")).toHaveTextContent("settings.data.autoLoadFailed");
    fail = false;
    await user.click(screen.getByRole("button", { name: "settings.data.retry" }));
    expect(await screen.findByText("settings.data.autoTitle")).toBeInTheDocument();
    expect(
      fetch.mock.calls.filter(([url]) => String(url) === "/api/backup/auto").length,
    ).toBeGreaterThan(1);
  });

  it("trims the folder before saving it", async () => {
    const user = userEvent.setup();
    const fetch = autoFetch();
    renderWithQuery(<AutoBackupCard />);

    const input = await screen.findByLabelText("settings.data.autoFolder");
    await user.clear(input);
    await user.type(input, "  /new-folder  ");
    await user.tab();

    await waitFor(() =>
      expect(patchBodies(fetch)).toContainEqual({ dir: "/new-folder", secret: "" }),
    );
  });

  it("has no serious or critical axe violations", async () => {
    autoFetch({ config: baseConfig({ lastAt: "2026-12-01T10:00:00.000Z" }) });
    const { container } = renderWithQuery(<AutoBackupCard />);
    await screen.findByText("settings.data.autoTitle");

    await expectNoSeriousA11yViolations(container);
  });
});
