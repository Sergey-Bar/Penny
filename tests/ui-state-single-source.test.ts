import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// A second EmptyState drifted once and made loading, error and empty look different per screen.
// The premium component is the one implementation; data-state re-exports it for QueryState callers.
describe("one empty state implementation", () => {
  it("keeps EmptyState in empty-state.tsx", () => {
    const source = readFileSync("src/components/ui/empty-state.tsx", "utf8");
    expect(source).toContain("export function EmptyState");
  });

  it("makes data-state re-export the same component instead of defining another one", () => {
    const source = readFileSync("src/components/ui/data-state.tsx", "utf8");
    expect(source).not.toContain("export function EmptyState");
    expect(source).not.toContain("export interface EmptyStateProps");
    expect(source).toContain('from "@/components/ui/empty-state"');
    expect(source).toContain("export { EmptyState };");
  });
});
