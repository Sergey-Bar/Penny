import { describe, expect, it } from "vitest";
import { formatDateTime } from "@/lib/formatters";

describe("formatDateTime locale mapping", () => {
  const date = new Date("2026-06-15T12:30:00Z");
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };

  it("formats every supported UI locale and leaves unknown locales to Intl", () => {
    expect(formatDateTime(date, undefined, options)).toContain("2026");
    expect(formatDateTime(date, "he", options)).toContain("2026");
    expect(formatDateTime(date, "en", options)).toContain("2026");
    expect(formatDateTime(date, "ru", options)).toMatch(/2026/);
    expect(formatDateTime(date, "fr-FR", options)).toContain("2026");
    expect(formatDateTime("2026-06-15T12:30:00Z", "ru", options)).toMatch(/2026/);
  });
});
