import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Reports used to render "no data" for loading, error and empty alike. Keep the shared state
// component in these screens so a future edit cannot silently drop the distinction again.
const REQUIRED = [
  "src/components/reports/trends-report.tsx",
  "src/components/reports/cash-flow-report.tsx",
  "src/components/reports/net-worth-report.tsx",
];

describe("query state adoption", () => {
  it.each(REQUIRED)("%s renders QueryState", (file) => {
    const source = readFileSync(file, "utf8");
    expect(source).toContain("<QueryState");
    expect(source).toContain('from "@/components/ui/data-state"');
  });
});
