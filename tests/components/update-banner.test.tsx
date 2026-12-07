import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdateBanner } from "@/components/layout/update-banner";
import { renderWithQuery, stubFetch } from "./helpers";

const renderBanner = (update: unknown) => {
  const fetchMock = stubFetch(() => new Response(JSON.stringify({ update }), { status: 200 }));
  const result = renderWithQuery(<UpdateBanner />);
  return { ...result, fetchMock };
};

const settled = async (client: ReturnType<typeof renderWithQuery>["client"]) =>
  waitFor(() => expect(client.getQueryState(["update"])?.status).toBe("success"));

beforeEach(() => localStorage.clear());
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("UpdateBanner", () => {
  it("shows a newer release with a known install kind", async () => {
    renderBanner({
      current: "1.2.0",
      latest: "1.3.0",
      url: "https://example.test/v1.3.0",
      install: "docker",
    });
    expect(await screen.findByTestId("update-banner")).toBeInTheDocument();
    expect(screen.getByText("update.title")).toBeInTheDocument();
    expect(screen.getByText("update.how_docker")).toBeInTheDocument();
  });

  it("falls back to source instructions for a missing or unknown install kind, never how_undefined", async () => {
    renderBanner({
      current: "1.2.0",
      latest: "1.3.0",
      url: "https://example.test/v1.3.0",
    });
    expect(await screen.findByTestId("update-banner")).toBeInTheDocument();
    expect(screen.getByText("update.how_source")).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it("stays hidden when the version is equal", async () => {
    const { client } = renderBanner({
      current: "1.3.0",
      latest: "1.3.0",
      url: "https://example.test/v1.3.0",
      install: "desktop",
    });
    await settled(client);
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });

  it("stays hidden when the payload is older than the running build", async () => {
    const { client } = renderBanner({
      current: "1.3.0",
      latest: "1.2.0",
      url: "https://example.test/v1.2.0",
      install: "desktop",
    });
    await settled(client);
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });

  it("stays hidden when the payload is malformed", async () => {
    const { client } = renderBanner({ latest: "1.4.0" });
    await settled(client);
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });

  it("remembers a dismissal per release and keeps the legacy key for compatibility", async () => {
    renderBanner({
      current: "1.2.0",
      latest: "1.3.0",
      url: "https://example.test/v1.3.0",
      install: "source",
    });
    await screen.findByTestId("update-banner");
    await userEvent.click(screen.getByRole("button", { name: "update.dismiss" }));
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
    expect(localStorage.getItem("penny.updateDismissed")).toBe("1.3.0");
    expect(localStorage.getItem("penny.updateDismissed.1.3.0")).toBe("1");

    renderBanner({
      current: "1.2.0",
      latest: "1.3.0",
      url: "https://example.test/v1.3.0",
      install: "source",
    });
    await waitFor(() => expect(screen.queryAllByTestId("update-banner")).toHaveLength(0));
  });
});
