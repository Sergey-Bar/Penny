import { describe, expect, it } from "vitest";
// @ts-expect-error -- a plain browser module without types
import { darkShot } from "../website/assets/site-chrome.js";

describe("site screenshots follow the theme", () => {
  it("maps a light screenshot to its dark twin, keeping the language and the relative path", () => {
    expect(darkShot("assets/shots/he/budget.webp")).toBe("assets/shots/he/dark/budget.webp");
    expect(darkShot("../assets/shots/en/fi.webp")).toBe("../assets/shots/en/dark/fi.webp");
    expect(darkShot("demo/he/transactions.webp")).toBe("assets/shots/he/dark/transactions.webp");
  });
  it("leaves pictures without a dark twin alone", () => {
    expect(darkShot("demo/he/accounts.webp")).toBeNull();
    expect(darkShot("assets/og-he.png")).toBeNull();
    expect(darkShot(null)).toBeNull();
  });
});
