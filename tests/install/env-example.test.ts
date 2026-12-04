import { describe, expect, it } from "vitest";
import fs from "node:fs";

const example = fs.readFileSync(".env.example", "utf8");

describe(".env.example documents the supported switches", () => {
  it.each(["PENNY_PUBLIC_URL", "PENSION_SCRAPERS_HEADFUL", "PENSION_SCRAPERS_NO_SANDBOX"])(
    "mentions %s",
    (name) => {
      expect(example).toContain(name);
    },
  );

  it("keeps the template syntactically UTF-8 and comment-based", () => {
    expect(example).not.toContain("\uFFFD");
    expect(example).toMatch(/^# PENNY_PUBLIC_URL=/m);
  });
});
