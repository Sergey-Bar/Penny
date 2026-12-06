import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { BackupCard } from "@/components/settings/backup-card";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

interface BackupFile {
  name: string;
  size: number;
  at: string;
}

interface BackupOptions {
  locked?: boolean;
  backups?: BackupFile[];
  download?: "ok" | "weakPassphrase";
  restore?: "ok" | "badFile";
  downloadNoFilename?: boolean;
  restoreNoCounts?: boolean;
  backupsPayload?: unknown;
}

function backupFetch(options: BackupOptions = {}) {
  const {
    locked = false,
    backups = [],
    download = "ok",
    restore = "ok",
    downloadNoFilename = false,
    restoreNoCounts = false,
    backupsPayload,
  } = options;
  return stubFetch((input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/lock")
      return jsonResponse({ enabled: locked, idleMinutes: 15, passkeys: [] });
    if (url === "/api/backup" && method === "POST") {
      if (download === "weakPassphrase") return jsonResponse({ error: "weakPassphrase" }, 400);
      return new Response(new Blob(["backup"]), {
        status: 200,
        headers: {
          "content-type": "application/octet-stream",
          ...(downloadNoFilename
            ? {}
            : { "content-disposition": 'attachment; filename="penny.pennybak"' }),
        },
      });
    }
    if (url === "/api/backup") return jsonResponse(backupsPayload ?? { backups });
    if (url === "/api/backup/restore" && method === "POST") {
      if (restore === "badFile") return jsonResponse({ error: "badFile" }, 400);
      return jsonResponse(restoreNoCounts ? {} : { counts: { transactions: 3 } });
    }
    return jsonResponse({});
  });
}

function bodyOf(fetchMock: ReturnType<typeof backupFetch>, url: string, method: string) {
  const call = fetchMock.mock.calls.find(
    ([input, init]) =>
      String(input) === url && (init as RequestInit | undefined)?.method === method,
  );
  return (call?.[1] as RequestInit | undefined)?.body;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BackupCard", () => {
  it("refuses a short passphrase and posts the backup request once it is long enough", async () => {
    const fetchMock = backupFetch();
    renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    const download = screen.getByRole("button", { name: "settings.data.backupDownload" });
    expect(download).toBeDisabled();

    await userEvent.type(passphrase, "short");
    expect(download).toBeDisabled();
    await userEvent.type(passphrase, "-and-long");
    expect(download).toBeEnabled();

    await userEvent.click(download);
    await waitFor(() =>
      expect(fetchMock.mock.calls.some((call) => (call[1] as RequestInit)?.method === "POST")).toBe(
        true,
      ),
    );
    const post = fetchMock.mock.calls.find((call) => (call[1] as RequestInit)?.method === "POST");
    expect(JSON.parse(String((post?.[1] as RequestInit).body))).toMatchObject({
      passphrase: "short-and-long",
    });
  });

  it("asks for the app-lock secret before it offers a download while the lock is on", async () => {
    backupFetch({ locked: true });
    renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    const download = screen.getByRole("button", { name: "settings.data.backupDownload" });

    await userEvent.type(passphrase, "long-enough");
    expect(download).toBeDisabled();

    await userEvent.type(screen.getByLabelText("settings.privacy.lockCurrent"), "secret");
    expect(download).toBeEnabled();
  });

  it("lists stored backups newest first and caps the visible list at five", async () => {
    backupFetch({
      backups: Array.from({ length: 6 }, (_, index) => ({
        name: `backup-${index}.pennybak`,
        size: 1024 * 1024,
        at: "2026-12-01T10:00:00.000Z",
      })),
    });
    renderWithQuery(<BackupCard />);

    expect(await screen.findByText("backup-0.pennybak")).toBeInTheDocument();
    expect(screen.getByText("backup-4.pennybak")).toBeInTheDocument();
    expect(screen.queryByText("backup-5.pennybak")).not.toBeInTheDocument();
    expect(screen.getAllByText(/1\.0 MB/)).toHaveLength(5);
    expect(screen.queryByText("settings.data.backupNone")).not.toBeInTheDocument();
  });

  it("says there are no stored backups instead of showing a bare list title", async () => {
    backupFetch({ backups: [] });
    renderWithQuery(<BackupCard />);

    expect(await screen.findByText("settings.data.backupNone")).toBeInTheDocument();
  });

  it("treats a failed backup list as empty but keeps the card usable", async () => {
    stubFetch((input) => {
      const url = String(input);
      if (url === "/api/lock")
        return jsonResponse({ enabled: false, idleMinutes: 15, passkeys: [] });
      if (url === "/api/backup") return jsonResponse({ error: "failed" }, 500);
      return jsonResponse({});
    });
    renderWithQuery(<BackupCard />);

    expect(await screen.findByText("settings.data.backupNone")).toBeInTheDocument();
    expect(screen.getByLabelText("settings.data.backupPassphrase")).toBeInTheDocument();
  });

  it("downloads a backup, clears the secrets and refreshes the list", async () => {
    const fetchMock = backupFetch();
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:backup");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    await userEvent.type(passphrase, "long-enough");
    await userEvent.click(screen.getByRole("button", { name: "settings.data.backupDownload" }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    expect(JSON.parse(String(bodyOf(fetchMock, "/api/backup", "POST")))).toMatchObject({
      passphrase: "long-enough",
    });
    await waitFor(() => expect(passphrase).toHaveValue(""));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:backup");
  });

  it("restores the selected file only after the passphrase and confirmation", async () => {
    const fetchMock = backupFetch();
    const user = userEvent.setup();
    const { container } = renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    await user.type(passphrase, "long-enough");

    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    await user.upload(
      fileInput as HTMLInputElement,
      new File(["backup"], "old.pennybak", { type: "application/octet-stream" }),
    );
    expect(screen.getByText("old.pennybak")).toBeInTheDocument();

    const restore = screen.getByRole("button", { name: "settings.data.backupRestore" });
    expect(restore).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "settings.data.backupRestoreConfirm" }));
    expect(restore).toBeEnabled();

    await user.click(restore);
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input) === "/api/backup/restore" &&
            (init as RequestInit | undefined)?.method === "POST",
        ),
      ).toBe(true),
    );
    const body = bodyOf(fetchMock, "/api/backup/restore", "POST") as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("passphrase")).toBe("long-enough");
    expect(body.get("file")).toBeInstanceOf(File);
    expect(await screen.findByText("settings.data.backupChooseFile")).toBeInTheDocument();
  });

  it("keeps the file and explains a restore the server rejects", async () => {
    const fetchMock = backupFetch({ restore: "badFile" });
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    const { container } = renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    await user.type(passphrase, "long-enough");
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["backup"], "broken.pennybak", { type: "application/octet-stream" }),
    );
    await user.click(screen.getByRole("checkbox", { name: "settings.data.backupRestoreConfirm" }));
    await user.click(screen.getByRole("button", { name: "settings.data.backupRestore" }));

    await waitFor(() => expect(error).toHaveBeenCalledWith("settings.data.backupBadFile"));
    expect(screen.getByText("broken.pennybak")).toBeInTheDocument();
    expect(bodyOf(fetchMock, "/api/backup/restore", "POST")).toBeInstanceOf(FormData);
  });

  it("downloads with the lock secret and falls back to the default file name", async () => {
    const fetchMock = backupFetch({ locked: true, downloadNoFilename: true });
    const success = vi.spyOn(toast, "success").mockImplementation(() => "id");
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fallback");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    const user = userEvent.setup();
    renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    const secret = await screen.findByLabelText("settings.privacy.lockCurrent");
    await user.type(passphrase, "long-enough");
    await user.type(secret, "lock-secret");
    await user.click(screen.getByRole("button", { name: "settings.data.backupDownload" }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    expect(downloads).toContain("penny-backup.pennybak");
    expect(JSON.parse(String(bodyOf(fetchMock, "/api/backup", "POST")))).toMatchObject({
      passphrase: "long-enough",
      secret: "lock-secret",
    });
    await waitFor(() => expect(passphrase).toHaveValue(""));
    expect(secret).toHaveValue("");
    expect(success).toHaveBeenCalledWith("settings.data.backupDone");
  });

  it("maps every backup download error code to its own message", async () => {
    let code = "weakPassphrase";
    const fetchMock = stubFetch((input, init) => {
      const url = String(input);
      if (url === "/api/lock")
        return jsonResponse({ enabled: false, idleMinutes: 15, passkeys: [] });
      if (url === "/api/backup" && init?.method === "POST")
        return jsonResponse({ error: code }, 400);
      return jsonResponse({ backups: [] });
    });
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    await user.type(passphrase, "long-enough");
    const download = screen.getByRole("button", { name: "settings.data.backupDownload" });
    const cases: Array<[string, string]> = [
      ["weakPassphrase", "settings.data.backupWeak"],
      ["badPassphrase", "settings.data.backupBadPassphrase"],
      ["badFile", "settings.data.backupBadFile"],
      ["fileRequired", "settings.data.backupFileMissing"],
      ["lockOn", "settings.data.backupLockOn"],
      ["corruptRestore", "settings.data.backupCorrupt"],
      ["wrong", "settings.privacy.lockError_wrong"],
      ["wait", "settings.privacy.lockError_wait"],
      ["unexpected", "settings.data.backupFailed"],
    ];

    for (const [nextCode, message] of cases) {
      code = nextCode;
      await waitFor(() => expect(download).toBeEnabled());
      await user.click(download);
      await waitFor(() => expect(error).toHaveBeenLastCalledWith(message));
    }
    expect(
      fetchMock.mock.calls.filter(
        ([input, init]) =>
          String(input) === "/api/backup" && (init as RequestInit | undefined)?.method === "POST",
      ),
    ).toHaveLength(cases.length);
  });

  it("falls back to the generic backup error when the failure body is not JSON", async () => {
    stubFetch((input, init) => {
      const url = String(input);
      if (url === "/api/lock")
        return jsonResponse({ enabled: false, idleMinutes: 15, passkeys: [] });
      if (url === "/api/backup" && init?.method === "POST")
        return new Response("not json", { status: 500 });
      return jsonResponse({ backups: [] });
    });
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    renderWithQuery(<BackupCard />);

    await user.type(await screen.findByLabelText("settings.data.backupPassphrase"), "long-enough");
    await user.click(screen.getByRole("button", { name: "settings.data.backupDownload" }));

    await waitFor(() => expect(error).toHaveBeenCalledWith("settings.data.backupFailed"));
  });

  it("clears the restore form even when the server returns no transaction count", async () => {
    const fetchMock = backupFetch({ restoreNoCounts: true });
    const success = vi.spyOn(toast, "success").mockImplementation(() => "id");
    const user = userEvent.setup();
    const { container } = renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    await user.type(passphrase, "long-enough");
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["backup"], "counts.pennybak", { type: "application/octet-stream" }),
    );
    const confirm = screen.getByRole("checkbox", {
      name: "settings.data.backupRestoreConfirm",
    });
    await user.click(confirm);
    await user.click(screen.getByRole("button", { name: "settings.data.backupRestore" }));

    await waitFor(() =>
      expect(bodyOf(fetchMock, "/api/backup/restore", "POST")).toBeInstanceOf(FormData),
    );
    await waitFor(() => expect(passphrase).toHaveValue(""));
    expect(confirm).not.toBeChecked();
    expect(await screen.findByText("settings.data.backupChooseFile")).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith("settings.data.backupRestored");
  });

  it("falls back to the generic restore error and keeps the chosen file", async () => {
    stubFetch((input, init) => {
      const url = String(input);
      if (url === "/api/lock")
        return jsonResponse({ enabled: false, idleMinutes: 15, passkeys: [] });
      if (url === "/api/backup/restore" && init?.method === "POST")
        return new Response("not json", { status: 500 });
      return jsonResponse({ backups: [] });
    });
    const error = vi.spyOn(toast, "error").mockImplementation(() => "id");
    const user = userEvent.setup();
    const { container } = renderWithQuery(<BackupCard />);

    await user.type(await screen.findByLabelText("settings.data.backupPassphrase"), "long-enough");
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["backup"], "keep.pennybak", { type: "application/octet-stream" }),
    );
    await user.click(screen.getByRole("checkbox", { name: "settings.data.backupRestoreConfirm" }));
    await user.click(screen.getByRole("button", { name: "settings.data.backupRestore" }));

    await waitFor(() => expect(error).toHaveBeenCalledWith("settings.data.backupFailed"));
    expect(screen.getByText("keep.pennybak")).toBeInTheDocument();
  });

  it("clears a chosen file when the picker is cancelled and keeps restore disabled", async () => {
    backupFetch();
    const user = userEvent.setup();
    const { container } = renderWithQuery(<BackupCard />);

    const passphrase = await screen.findByLabelText("settings.data.backupPassphrase");
    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    await user.type(passphrase, "long-enough");
    await user.upload(
      fileInput as HTMLInputElement,
      new File(["backup"], "cancelled.pennybak", { type: "application/octet-stream" }),
    );
    expect(screen.getByText("cancelled.pennybak")).toBeInTheDocument();

    fireEvent.change(fileInput as HTMLInputElement, { target: { files: [] } });
    fireEvent.change(fileInput as HTMLInputElement, { target: { files: null } });
    expect(screen.getByText("settings.data.backupChooseFile")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "settings.data.backupRestoreConfirm" }));
    expect(screen.getByRole("button", { name: "settings.data.backupRestore" })).toBeDisabled();
  });

  it("treats a backup response without a list as empty", async () => {
    backupFetch({ backupsPayload: {} });
    renderWithQuery(<BackupCard />);

    expect(await screen.findByText("settings.data.backupNone")).toBeInTheDocument();
  });

  it("shows a retry instead of an empty list when backups cannot be loaded", async () => {
    const user = userEvent.setup();
    let fail = true;
    const fetch = stubFetch((input) => {
      const url = String(input);
      if (url === "/api/lock")
        return jsonResponse({ enabled: false, idleMinutes: 15, passkeys: [] });
      if (url === "/api/backup") {
        if (fail) return jsonResponse({ message: "offline" }, 500);
        return jsonResponse({ backups: [] });
      }
      return jsonResponse({});
    });
    renderWithQuery(<BackupCard />);

    expect(await screen.findByRole("alert")).toHaveTextContent("settings.data.backupListFailed");
    expect(screen.queryByText("settings.data.backupNone")).not.toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole("button", { name: "settings.data.retry" }));
    expect(await screen.findByText("settings.data.backupNone")).toBeInTheDocument();
    expect(
      fetch.mock.calls.filter(([url]) => String(url) === "/api/backup").length,
    ).toBeGreaterThan(1);
  });

  it("has no serious or critical axe violations", async () => {
    backupFetch();
    const { container } = renderWithQuery(<BackupCard />);
    await screen.findByLabelText("settings.data.backupPassphrase");
    await expectNoSeriousA11yViolations(container);
  });
});
