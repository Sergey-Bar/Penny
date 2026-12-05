import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WipeCard } from "@/components/settings/wipe-card";
import { expectNoSeriousA11yViolations, jsonResponse, renderWithQuery, stubFetch } from "./helpers";

interface WipeOptions {
  locked?: boolean;
  error?: "wrong" | "failed" | null;
}

function wipeFetch(options: WipeOptions = {}) {
  const { locked = false, error = "wrong" } = options;
  return stubFetch((input, init) => {
    const url = String(input);
    if (url === "/api/lock")
      return jsonResponse({ enabled: locked, idleMinutes: 15, passkeys: [] });
    if (url === "/api/data/wipe" && init?.method === "POST") {
      if (error === "wrong") return jsonResponse({ error: "wrong" }, 401);
      if (error === "failed") return jsonResponse({ error: "failed" }, 400);
      return jsonResponse({ success: true });
    }
    return jsonResponse({});
  });
}

function wipeBody(fetchMock: ReturnType<typeof wipeFetch>) {
  const call = fetchMock.mock.calls.find(
    ([input, init]) =>
      String(input) === "/api/data/wipe" && (init as RequestInit | undefined)?.method === "POST",
  );
  return JSON.parse(String((call?.[1] as RequestInit | undefined)?.body));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("WipeCard", () => {
  it("stays disabled until the exact confirmation word, then shows the server error", async () => {
    wipeFetch();
    renderWithQuery(<WipeCard />);

    const confirm = await screen.findByLabelText(/settings\.privacy\.wipeConfirm/);
    const submit = screen.getByRole("button", { name: "settings.privacy.wipeCta" });
    expect(submit).toBeDisabled();

    await userEvent.type(confirm, "delete");
    expect(submit).toBeDisabled();
    await userEvent.clear(confirm);
    await userEvent.type(confirm, "מחיקה");
    expect(submit).toBeEnabled();

    await userEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("settings.privacy.lockError_wrong");
  });

  it("accepts the word with surrounding whitespace", async () => {
    wipeFetch({ error: null });
    const user = userEvent.setup();
    renderWithQuery(<WipeCard />);

    const confirm = await screen.findByLabelText(/settings\.privacy\.wipeConfirm/);
    await user.type(confirm, " מחיקה ");
    expect(screen.getByRole("button", { name: "settings.privacy.wipeCta" })).toBeEnabled();
  });

  it("requires the lock secret as well as the word when the app lock is on", async () => {
    const fetchMock = wipeFetch({ locked: true, error: null });
    const user = userEvent.setup();
    vi.spyOn(window.location, "assign").mockImplementation(() => {});
    renderWithQuery(<WipeCard />);

    const confirm = await screen.findByLabelText(/settings\.privacy\.wipeConfirm/);
    await user.type(confirm, "מחיקה");
    const submit = screen.getByRole("button", { name: "settings.privacy.wipeCta" });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText("settings.privacy.lockCurrent"), "secret");
    expect(submit).toBeEnabled();
    await user.click(submit);

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/data/wipe")).toBe(true),
    );
    expect(wipeBody(fetchMock)).toMatchObject({ confirm: "מחיקה", secret: "secret" });
  });

  it("wipes, then returns to the first-run screen", async () => {
    wipeFetch({ error: null });
    const user = userEvent.setup();
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {});
    renderWithQuery(<WipeCard />);

    const confirm = await screen.findByLabelText(/settings\.privacy\.wipeConfirm/);
    await user.type(confirm, "מחיקה");
    await user.click(screen.getByRole("button", { name: "settings.privacy.wipeCta" }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the generic lock failure for any other server error", async () => {
    wipeFetch({ error: "failed" });
    const user = userEvent.setup();
    renderWithQuery(<WipeCard />);

    const confirm = await screen.findByLabelText(/settings\.privacy\.wipeConfirm/);
    await user.type(confirm, "מחיקה");
    await user.click(screen.getByRole("button", { name: "settings.privacy.wipeCta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("settings.privacy.lockError_failed");
  });

  it("has no serious or critical axe violations", async () => {
    wipeFetch();
    const { container } = renderWithQuery(<WipeCard />);
    await screen.findByLabelText(/settings\.privacy\.wipeConfirm/);
    await expectNoSeriousA11yViolations(container);
  });

  it("has no serious or critical axe violations in the locked state", async () => {
    wipeFetch({ locked: true });
    const { container } = renderWithQuery(<WipeCard />);
    await screen.findByLabelText("settings.privacy.lockCurrent");
    await expectNoSeriousA11yViolations(container);
  });
});
