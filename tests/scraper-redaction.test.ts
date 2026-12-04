import { describe, expect, it } from "vitest";
import { sanitizeScrapeError } from "@/server/scrapers/index";

describe("scraper error redaction", () => {
  it("removes a password the bank echoed in its own error text", () => {
    const message = "login failed for 12345678/Summer2024!";
    const out = sanitizeScrapeError(new Error(message), {
      username: "12345678",
      password: "Summer2024!",
    });
    expect(out).not.toContain("Summer2024!");
    expect(out).not.toContain("12345678");
    expect(out).toContain("[redacted]");
  });

  it("does not let a short secret mangle the message", () => {
    expect(sanitizeScrapeError(new Error("bad password"), { password: "abc" })).toContain(
      "bad password",
    );
  });
});
