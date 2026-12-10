import { describe, expect, it } from "vitest";
import { homeViewFrom } from "@/lib/home-view";

describe("homeViewFrom", () => {
  it("opens Home on Focus unless a saved view says otherwise", () => {
    expect(homeViewFrom(undefined)).toBe("focus");
    expect(homeViewFrom(null)).toBe("focus");
    expect(homeViewFrom("")).toBe("focus");
    expect(homeViewFrom("focus")).toBe("focus");
    expect(homeViewFrom("anything-else")).toBe("focus");
    expect(homeViewFrom("full")).toBe("full");
    expect(homeViewFrom("detailed")).toBe("full");
  });
});

import { AVATAR_COLORS, avatarColorFor } from "@/lib/profile-avatar";

describe("avatarColorFor", () => {
  it("gives a profile with no choice a steady colour from the palette", () => {
    expect(AVATAR_COLORS).toContain(avatarColorFor(1, null));
    expect(avatarColorFor(3, null)).toBe(avatarColorFor(3, undefined));
  });
  it("keeps a current choice and shows a retired one as its counterpart", () => {
    expect(avatarColorFor(1, AVATAR_COLORS[4])).toBe(AVATAR_COLORS[4]);
    expect(avatarColorFor(1, "#7C5CFF")).toBe(AVATAR_COLORS[1]);
    expect(avatarColorFor(1, "#7c5cff")).not.toBe("#7c5cff");
  });
});

describe("rememberHomeView", () => {
  it("stores a year-long cookie and opens Full for the old detailed name", async () => {
    const { rememberHomeView } = await import("@/lib/home-view");
    const jar = { cookie: "" };
    Object.defineProperty(globalThis, "document", { value: jar, configurable: true });
    rememberHomeView("full");
    expect(jar.cookie).toContain("home_view=full");
    rememberHomeView("today");
    expect(jar.cookie).toContain("home_view=today");
  });
});
