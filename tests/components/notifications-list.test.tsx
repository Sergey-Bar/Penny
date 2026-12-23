import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, renderWithQuery, stubFetch } from "./helpers";
import { NotificationsList } from "@/components/layout/notifications-list";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => Object.assign((key: string) => key, { has: () => false }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("NotificationsList", () => {
  it("lists what happened inside Pip's panel, and marking all as read clears the new dots", async () => {
    const at = "2026-12-20 08:00:00";
    stubFetch(() =>
      jsonResponse({
        items: [
          { key: "a", kind: "syncDone", at, provider: "leumi", count: 4, href: "/transactions" },
          { key: "b", kind: "syncFailed", at, provider: "leumi", href: "/settings/connections" },
        ],
      }),
    );
    renderWithQuery(<NotificationsList />);
    expect(await screen.findAllByRole("link")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
    expect(JSON.parse(localStorage.getItem("penny.readNotifications")!)).toEqual(["a", "b"]);
  });
});
